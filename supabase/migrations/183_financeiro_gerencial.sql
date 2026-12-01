-- ============================================================================
-- 183 · Financeiro gerencial (Onda 2): categoria e fornecedor no título,
--       lançamento previsto com recorrência, responsável e estorno com motivo
-- ============================================================================
-- Agraas Gestão, 30/11/2026. Especificação: docs/produto/mini-erp-gerencial-
-- especificacao.md ("Transversal" e "Onda 2 — Financeiro gerencial"). Pagar
-- primeiro: toda conta sem nota diz para onde vai o dinheiro (categoria, nunca
-- "Outros"), de quem é (fornecedor), quem lançou e quem desfez a baixa e por
-- quê. Despesa recorrente entra como PREVISÃO na projeção de caixa e é
-- oficializada quando a conta ou a nota chega.
--
-- ADITIVA em titulos_financeiros (172). Colunas novas, todas nullable:
--   categoria_id   → categorias_gerenciais (181). FK sem ON DELETE (NO ACTION):
--                    categoria em uso não some; desativa-se (ativo = false).
--                    NO ACTION, e não RESTRICT, para a exclusão em cascata de
--                    um cliente continuar funcionando (checagem no fim do comando).
--   fornecedor_id  → suppliers. ON DELETE SET NULL: contraparte_nome continua
--                    guardando o nome por extenso.
--   recorrencia_id → agrupa os meses de um "repetir todo mês por N meses".
--   criado_por     → auth.uid() de quem lançou (NULL nas linhas antigas e nas
--                    gravadas sem sessão, como a importação por service_role).
--
-- Lançamento previsto = status 'previsto' (o CHECK de status ganha o valor).
-- Alternativa descartada: coluna booleana `previsto`. Com status próprio, tudo
-- o que já filtra status = 'aberto' ou 'pago' (Início, fechamento, pacote do
-- contador, saldo de 30 dias) ignora a previsão sem mudar uma linha; com
-- booleano, cada leitura existente teria de aprender a excluí-la — e quebraria
-- em produção antes desta migration (coluna ausente). Quem lê sem filtro de
-- status (resultado por centro) passa a pular 'previsto' no app.
--
-- Categoria obrigatória em título SEM NOTA (sem fiscal_invoice_id e sem
-- fiscal_note_id) criado daqui para frente: TRIGGER, não CHECK ... NOT VALID.
-- Motivo: um CHECK NOT VALID é conferido em todo UPDATE da linha — a baixa e o
-- desfazer de um título antigo sem categoria passariam a falhar. O trigger
-- cobra no INSERT e só recusa, no UPDATE, quem TIRA a categoria de um título
-- sem nota. A exclusão de uma nota (FK ON DELETE SET NULL nos vínculos) não
-- mexe em categoria_id e segue passando.
--
-- Funções (SECURITY DEFINER, search_path fixo, guarda de posse da 181):
--   criar_titulo_avulso(...)            conta sem nota; parcelada ou recorrente
--                                       (1º mês aberto, os demais previstos)
--   oficializar_titulo_previsto(...)    previsto → aberto (valor real) ou
--                                       ligado a uma nota
--   estornar_baixa_titulo(...)          pago → aberto com motivo na auditoria
-- A baixa continua sendo o UPDATE do app: o trigger da 181 já grava quem baixou.
-- Guarda: _estoque_guarda_posse (181) — só o PRÓPRIO cliente do JWT ou
-- chamada interna sem JWT; o admin NÃO passa (a conta demo é admin: com a
-- isenção, um client_id trocado gravaria na conta de outro).
--
-- "Outros" não vira categoria: o CHECK categorias_gerenciais_sem_generico
-- (181) recusa o nome; esta migration não cria categoria nenhuma.
--
-- Endurecimento pedido pelo ensaio da 176: anon sem privilégio em
-- produto_apelidos; o mesmo em titulos_financeiros (a RLS já barrava; anon
-- ainda tinha TRUNCATE, que a RLS não cobre).
--
-- NÃO APLICAR sem ordem expressa do Lucas (regra de casa D-10).
-- Depende da 172 (titulos_financeiros, centros_custo) e da 181
-- (categorias_gerenciais, auditoria_eventos, _auditar, _estoque_guarda_posse,
-- trigger de auditoria dos títulos). Ordem: 176 + 181 (+182) → 183.
-- Rollback: supabase/rollbacks/183_down.sql (antes do 181_down).
-- ============================================================================

BEGIN;

-- ── 0. Dependências ──────────────────────────────────────────────────────────
DO $$
BEGIN
  IF to_regclass('public.titulos_financeiros') IS NULL OR to_regclass('public.centros_custo') IS NULL THEN
    RAISE EXCEPTION '183 depende da 172 (titulos_financeiros, centros_custo): aplique a 172 antes';
  END IF;
  IF to_regclass('public.categorias_gerenciais') IS NULL
     OR to_regclass('public.auditoria_eventos') IS NULL
     OR to_regprocedure('public._auditar(uuid,text,uuid,text,jsonb,jsonb,text)') IS NULL
     OR to_regprocedure('public._estoque_guarda_posse(uuid)') IS NULL THEN
    RAISE EXCEPTION '183 depende da 181 (categorias_gerenciais, auditoria_eventos, _auditar, _estoque_guarda_posse): aplique a 181 antes';
  END IF;
END $$;

-- ── 1. Colunas novas ─────────────────────────────────────────────────────────
ALTER TABLE public.titulos_financeiros
  ADD COLUMN IF NOT EXISTS categoria_id   uuid REFERENCES public.categorias_gerenciais(id),
  ADD COLUMN IF NOT EXISTS fornecedor_id  uuid REFERENCES public.suppliers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS recorrencia_id uuid,
  ADD COLUMN IF NOT EXISTS criado_por     uuid DEFAULT auth.uid();

-- Status ganha 'previsto'. DROP + ADD é idempotente; a revalidação é barata.
ALTER TABLE public.titulos_financeiros DROP CONSTRAINT IF EXISTS titulos_financeiros_status_check;
ALTER TABLE public.titulos_financeiros ADD CONSTRAINT titulos_financeiros_status_check
  CHECK (status IN ('aberto','pago','cancelado','previsto'));

-- Previsão não tem baixa nem nota: ao chegar a nota, ou ela vira a conta
-- (status aberto) ou é substituída pelas contas da nota (cancelada).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                  WHERE conrelid = 'public.titulos_financeiros'::regclass AND conname = 'titulo_previsto_coerente') THEN
    ALTER TABLE public.titulos_financeiros ADD CONSTRAINT titulo_previsto_coerente CHECK (
      status <> 'previsto'
      OR (data_baixa IS NULL AND valor_baixa IS NULL AND fiscal_invoice_id IS NULL AND fiscal_note_id IS NULL));
  END IF;
END $$;

-- FK sem índice vira seq scan no ON DELETE e nas visões por categoria/fornecedor.
CREATE INDEX IF NOT EXISTS titulos_categoria_idx
  ON public.titulos_financeiros (categoria_id) WHERE categoria_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS titulos_fornecedor_idx
  ON public.titulos_financeiros (fornecedor_id) WHERE fornecedor_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS titulos_recorrencia_idx
  ON public.titulos_financeiros (recorrencia_id) WHERE recorrencia_id IS NOT NULL;

-- ── 2. Regras de gravação (trigger) ──────────────────────────────────────────
-- SECURITY INVOKER de propósito (mesmo raciocínio da 181): para o usuário
-- comum a RLS já esconde categoria/fornecedor/conta de outro cliente (a busca
-- falha); para admin, service_role e as funções abaixo, a comparação de
-- client_id decide.
CREATE OR REPLACE FUNCTION public.tg_titulos_financeiros_regras()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_sem_nota boolean := NEW.fiscal_invoice_id IS NULL AND NEW.fiscal_note_id IS NULL;
  v_mudou_cliente boolean := TG_OP = 'UPDATE' AND NEW.client_id IS DISTINCT FROM OLD.client_id;
BEGIN
  -- Quem lançou: a sessão manda (não dá para gravar em nome de outro); sem
  -- JWT (service_role, migration), vale o que vier. Depois, não muda mais.
  IF TG_OP = 'INSERT' THEN
    IF auth.uid() IS NOT NULL THEN NEW.criado_por := auth.uid(); END IF;
  ELSE
    NEW.criado_por := OLD.criado_por;
  END IF;

  -- Categoria obrigatória em título sem nota (ver cabeçalho).
  IF v_sem_nota AND NEW.categoria_id IS NULL
     AND (TG_OP = 'INSERT' OR OLD.categoria_id IS NOT NULL) THEN
    RAISE EXCEPTION 'conta sem nota precisa de categoria'
      USING ERRCODE = '23514', HINT = 'Escolha a categoria (sem "Outros").';
  END IF;

  -- Referências do mesmo cliente (FK não passa por RLS).
  IF NEW.categoria_id IS NOT NULL
     AND (TG_OP = 'INSERT' OR v_mudou_cliente OR NEW.categoria_id IS DISTINCT FROM OLD.categoria_id)
     AND NOT EXISTS (SELECT 1 FROM public.categorias_gerenciais c
                      WHERE c.id = NEW.categoria_id AND c.client_id = NEW.client_id) THEN
    RAISE EXCEPTION 'titulos_financeiros.categoria_id aponta para categoria de outro cliente ou inexistente'
      USING ERRCODE = '23503';
  END IF;
  IF NEW.fornecedor_id IS NOT NULL
     AND (TG_OP = 'INSERT' OR v_mudou_cliente OR NEW.fornecedor_id IS DISTINCT FROM OLD.fornecedor_id)
     AND NOT EXISTS (SELECT 1 FROM public.suppliers s
                      WHERE s.id = NEW.fornecedor_id AND s.client_id = NEW.client_id) THEN
    RAISE EXCEPTION 'titulos_financeiros.fornecedor_id aponta para fornecedor de outro cliente ou inexistente'
      USING ERRCODE = '23503';
  END IF;
  -- A policy da 172 não amarrava a conta bancária da baixa; fica amarrada aqui.
  IF NEW.bank_account_id IS NOT NULL
     AND (TG_OP = 'INSERT' OR v_mudou_cliente OR NEW.bank_account_id IS DISTINCT FROM OLD.bank_account_id)
     AND NOT EXISTS (SELECT 1 FROM public.bank_accounts b
                      WHERE b.id = NEW.bank_account_id AND b.client_id = NEW.client_id) THEN
    RAISE EXCEPTION 'titulos_financeiros.bank_account_id aponta para conta de outro cliente ou inexistente'
      USING ERRCODE = '23503';
  END IF;

  RETURN NEW;
END
$fn$;

DROP TRIGGER IF EXISTS trg_titulos_regras ON public.titulos_financeiros;
CREATE TRIGGER trg_titulos_regras
  BEFORE INSERT OR UPDATE ON public.titulos_financeiros
  FOR EACH ROW EXECUTE FUNCTION public.tg_titulos_financeiros_regras();

-- ── 3. Helpers ───────────────────────────────────────────────────────────────

-- Natureza sugerida pela categoria. Espelha naturezaSugerida() em
-- lib/gestao/financeiro-visoes.ts (o teste confere os termos): investimento e
-- financeiro ficam fora do custo; diesel é estoque — o custo entra no
-- abastecimento, como na compra de diesel por nota (lib/gestao/titulos.ts).
-- A tela sempre manda a natureza escolhida; isto vale quando ela não vem.
CREATE OR REPLACE FUNCTION public.natureza_da_categoria(p_grupo text, p_nome text, p_tipo text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = pg_catalog, pg_temp
AS $fn$
  SELECT CASE
    WHEN p_tipo = 'investimento' OR x.g IN ('investimento', 'investimentos') THEN 'investimento'
    WHEN p_tipo = 'financeiro' OR x.g IN ('financeiro', 'financeiros') THEN 'financeiro'
    WHEN x.n ~ '^(oleo )?diesel( |$)' THEN 'estoque'
    ELSE 'custo'
  END
  FROM (SELECT
          btrim(regexp_replace(translate(lower(coalesce(p_grupo, '')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),
                               '[^a-z0-9]+', ' ', 'g')) AS g,
          btrim(regexp_replace(translate(lower(coalesce(p_nome, '')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),
                               '[^a-z0-9]+', ' ', 'g')) AS n) x
$fn$;

-- Fornecedor digitado no lançamento: acha por CPF/CNPJ (com ou sem máscara)
-- ou, sem documento, pelo nome; senão cadastra e registra na auditoria
-- (automação revisável). Mesmo critério de busca de _estoque_fornecedor (181),
-- com a origem certa na observação.
CREATE OR REPLACE FUNCTION public._financeiro_fornecedor(
  p_cliente uuid, p_nome text, p_doc text,
  OUT fornecedor_id uuid, OUT criado boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_doc  text := nullif(upper(regexp_replace(coalesce(p_doc, ''), '[^0-9A-Za-z]', '', 'g')), '');
  v_nome text := nullif(btrim(regexp_replace(coalesce(p_nome, ''), '\s+', ' ', 'g')), '');
  v_fmt  text;
BEGIN
  criado := false;
  IF v_doc IS NOT NULL AND v_doc !~ '^([0-9]{11}|[0-9A-Z]{12}[0-9]{2})$' THEN
    RAISE EXCEPTION 'CPF ou CNPJ do fornecedor inválido' USING ERRCODE = '22023';
  END IF;
  IF v_nome IS NULL OR char_length(v_nome) NOT BETWEEN 2 AND 200 THEN
    RAISE EXCEPTION 'informe o nome do fornecedor' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('fornecedor:' || p_cliente::text || ':' || coalesce(v_doc, lower(v_nome)), 0));
  IF v_doc IS NOT NULL THEN
    SELECT s.id INTO fornecedor_id
      FROM public.suppliers s
     WHERE s.client_id = p_cliente
       AND upper(regexp_replace(coalesce(s.cnpj, ''), '[^0-9A-Za-z]', '', 'g')) = v_doc
     ORDER BY s.active DESC, s.created_at
     LIMIT 1;
  ELSE
    SELECT s.id INTO fornecedor_id
      FROM public.suppliers s
     WHERE s.client_id = p_cliente AND lower(btrim(s.name)) = lower(v_nome)
     ORDER BY s.active DESC, s.created_at
     LIMIT 1;
  END IF;
  IF fornecedor_id IS NOT NULL THEN RETURN; END IF;

  v_fmt := CASE
    WHEN length(v_doc) = 14 THEN substr(v_doc, 1, 2) || '.' || substr(v_doc, 3, 3) || '.' || substr(v_doc, 6, 3)
                                 || '/' || substr(v_doc, 9, 4) || '-' || substr(v_doc, 13, 2)
    WHEN length(v_doc) = 11 THEN substr(v_doc, 1, 3) || '.' || substr(v_doc, 4, 3) || '.' || substr(v_doc, 7, 3)
                                 || '-' || substr(v_doc, 10, 2)
  END;
  INSERT INTO public.suppliers (client_id, name, cnpj, active, notes)
  VALUES (p_cliente, v_nome, v_fmt, true, 'Cadastrado num lançamento de conta a pagar (Agraas Gestão).')
  RETURNING id INTO fornecedor_id;
  criado := true;
  PERFORM public._auditar(p_cliente, 'suppliers', fornecedor_id, 'criacao', NULL,
    (SELECT to_jsonb(s) FROM public.suppliers s WHERE s.id = fornecedor_id),
    'Fornecedor cadastrado no lançamento de conta a pagar');
END
$fn$;

-- ── 4. Conta sem nota (avulsa) ───────────────────────────────────────────────
-- p_valor: total (dividido em p_parcelas, a última absorve os centavos) ou,
-- com p_repetir_meses, o valor de CADA mês. Recorrente: o 1º mês nasce em
-- aberto e os seguintes como previsão; p_previsto = true faz todos nascerem
-- previsão. Vencimentos mês a mês a partir do primeiro, mantendo o dia (ou o
-- último dia do mês) — mesma regra de somaMeses() no app.
-- Fornecedor (só a pagar): p_fornecedor existente, ou p_contraparte_nome (+
-- p_contraparte_doc) acha/cadastra. A receber: contraparte em texto livre.
-- Natureza (só a pagar): a escolhida na tela; sem ela, pela categoria.
CREATE OR REPLACE FUNCTION public.criar_titulo_avulso(
  p_cliente uuid,
  p_tipo text,
  p_descricao text,
  p_valor numeric,
  p_vencimento date,
  p_categoria uuid,
  p_fornecedor uuid DEFAULT NULL,
  p_contraparte_nome text DEFAULT NULL,
  p_contraparte_doc text DEFAULT NULL,
  p_centro uuid DEFAULT NULL,
  p_natureza text DEFAULT NULL,
  p_parcelas integer DEFAULT 1,
  p_repetir_meses integer DEFAULT NULL,
  p_previsto boolean DEFAULT false,
  p_notas text DEFAULT NULL,
  p_categoria_sugerida boolean DEFAULT false)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_desc        text := btrim(regexp_replace(coalesce(p_descricao, ''), '\s+', ' ', 'g'));
  v_notas       text := nullif(btrim(coalesce(p_notas, '')), '');
  v_parc        integer := coalesce(p_parcelas, 1);
  v_recorrente  boolean := p_repetir_meses IS NOT NULL;
  v_n           integer;
  v_cat         record;
  v_nat         text;
  v_forn        uuid;
  v_forn_r      record;
  v_forn_criado boolean := false;
  v_contra_nome text;
  v_contra_doc  text;
  v_recorr      uuid;
  v_cent        bigint;
  v_base        bigint;
  v_i           integer;
  v_id          uuid;
  v_ids         uuid[] := '{}';
  v_status      text;
  v_valor       numeric;
  v_previstos   integer := 0;
  v_detalhe     text;
BEGIN
  PERFORM public._estoque_guarda_posse(p_cliente);

  IF p_tipo IS NULL OR p_tipo NOT IN ('pagar','receber') THEN
    RAISE EXCEPTION 'escolha se é conta a pagar ou a receber' USING ERRCODE = '22023';
  END IF;
  IF char_length(v_desc) NOT BETWEEN 2 AND 160 THEN
    RAISE EXCEPTION 'descreva a conta em poucas palavras (2 a 160 letras)' USING ERRCODE = '22023';
  END IF;
  IF p_valor IS NULL OR p_valor <= 0 OR p_valor > 999999999 THEN
    RAISE EXCEPTION 'valor inválido' USING ERRCODE = '22023';
  END IF;
  IF p_vencimento IS NULL OR p_vencimento < DATE '2000-01-01' OR p_vencimento > DATE '2100-12-31' THEN
    RAISE EXCEPTION 'vencimento inválido' USING ERRCODE = '22023';
  END IF;
  IF v_parc NOT BETWEEN 1 AND 60 THEN
    RAISE EXCEPTION 'o número de parcelas deve ficar entre 1 e 60' USING ERRCODE = '22023';
  END IF;
  IF v_recorrente AND p_repetir_meses NOT BETWEEN 2 AND 60 THEN
    RAISE EXCEPTION 'a repetição vai de 2 a 60 meses' USING ERRCODE = '22023';
  END IF;
  IF v_recorrente AND v_parc > 1 THEN
    RAISE EXCEPTION 'escolha parcelar ou repetir todo mês, não os dois' USING ERRCODE = '22023';
  END IF;
  IF char_length(coalesce(v_notas, '')) > 500 THEN
    RAISE EXCEPTION 'observação longa demais (máximo 500 caracteres)' USING ERRCODE = '22023';
  END IF;

  -- Categoria do cliente, ativa e do lado certo (despesa não vira receita).
  SELECT c.id, c.grupo, c.nome, c.tipo, c.ativo INTO v_cat
    FROM public.categorias_gerenciais c
   WHERE c.id = p_categoria AND c.client_id = p_cliente;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'escolha a categoria' USING ERRCODE = '22023';
  END IF;
  IF NOT v_cat.ativo THEN
    RAISE EXCEPTION 'a categoria % está desativada', v_cat.nome USING ERRCODE = '22023';
  END IF;
  IF p_tipo = 'pagar' AND v_cat.tipo = 'receita' THEN
    RAISE EXCEPTION '% é categoria de receita: use uma de despesa para conta a pagar', v_cat.nome USING ERRCODE = '22023';
  END IF;
  IF p_tipo = 'receber' AND v_cat.tipo NOT IN ('receita','financeiro') THEN
    RAISE EXCEPTION '% é categoria de despesa: use uma de receita para conta a receber', v_cat.nome USING ERRCODE = '22023';
  END IF;

  -- Natureza: só tem efeito a pagar (172); a receber fica no padrão.
  IF p_tipo = 'pagar' THEN
    v_nat := coalesce(nullif(btrim(coalesce(p_natureza, '')), ''), public.natureza_da_categoria(v_cat.grupo, v_cat.nome, v_cat.tipo));
    IF v_nat NOT IN ('custo','estoque','investimento','financeiro') THEN
      RAISE EXCEPTION 'natureza inválida' USING ERRCODE = '22023';
    END IF;
  ELSE
    v_nat := 'custo';
  END IF;

  IF p_centro IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.centros_custo cc WHERE cc.id = p_centro AND cc.client_id = p_cliente) THEN
    RAISE EXCEPTION 'centro de custo não encontrado' USING ERRCODE = 'P0002';
  END IF;

  -- Contraparte.
  IF p_tipo = 'pagar' THEN
    IF p_fornecedor IS NOT NULL THEN
      SELECT s.id, s.name, s.cnpj INTO v_forn_r
        FROM public.suppliers s WHERE s.id = p_fornecedor AND s.client_id = p_cliente;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'fornecedor não encontrado' USING ERRCODE = 'P0002';
      END IF;
      v_forn := v_forn_r.id;
    ELSIF nullif(btrim(coalesce(p_contraparte_nome, '')), '') IS NOT NULL THEN
      SELECT * INTO v_forn_r FROM public._financeiro_fornecedor(p_cliente, p_contraparte_nome, p_contraparte_doc);
      v_forn := v_forn_r.fornecedor_id;
      v_forn_criado := v_forn_r.criado;
    END IF;
    IF v_forn IS NOT NULL THEN
      SELECT s.name, nullif(regexp_replace(coalesce(s.cnpj, ''), '[^0-9A-Za-z]', '', 'g'), '')
        INTO v_contra_nome, v_contra_doc
        FROM public.suppliers s WHERE s.id = v_forn;
    END IF;
  ELSE
    v_contra_nome := nullif(left(btrim(coalesce(p_contraparte_nome, '')), 120), '');
    v_contra_doc := nullif(upper(regexp_replace(coalesce(p_contraparte_doc, ''), '[^0-9A-Za-z]', '', 'g')), '');
  END IF;

  v_n := CASE WHEN v_recorrente THEN p_repetir_meses ELSE v_parc END;
  IF v_recorrente THEN v_recorr := gen_random_uuid(); END IF;
  v_cent := round(p_valor * 100)::bigint;
  v_base := v_cent / v_parc;
  IF v_base < 1 THEN
    RAISE EXCEPTION 'o valor é pequeno demais para tantas parcelas' USING ERRCODE = '22023';
  END IF;

  v_detalhe := left(concat_ws(' · ',
    'Lançamento manual',
    CASE WHEN v_recorrente THEN 'repete todo mês por ' || p_repetir_meses || ' meses' END,
    CASE WHEN v_parc > 1 THEN v_parc || ' parcelas' END,
    CASE WHEN coalesce(p_previsto, false) THEN 'previsão' END,
    CASE WHEN coalesce(p_categoria_sugerida, false) THEN 'categoria sugerida pelo último lançamento do fornecedor' END,
    CASE WHEN v_forn_criado THEN 'fornecedor cadastrado agora' END), 300);

  FOR v_i IN 1..v_n LOOP
    IF v_recorrente THEN
      v_valor := round(p_valor, 2);
      v_status := CASE WHEN v_i = 1 AND NOT coalesce(p_previsto, false) THEN 'aberto' ELSE 'previsto' END;
    ELSE
      v_valor := (CASE WHEN v_i = v_parc THEN v_cent - v_base * (v_parc - 1) ELSE v_base END)::numeric / 100;
      v_status := CASE WHEN coalesce(p_previsto, false) THEN 'previsto' ELSE 'aberto' END;
    END IF;

    INSERT INTO public.titulos_financeiros (
      client_id, tipo, descricao, contraparte_nome, contraparte_doc, numero_parcela, valor, vencimento, status,
      centro_custo_id, origem, natureza, notas, categoria_id, fornecedor_id, recorrencia_id)
    VALUES (
      p_cliente, p_tipo, v_desc, v_contra_nome, v_contra_doc,
      CASE WHEN NOT v_recorrente AND v_parc > 1 THEN v_i || '/' || v_parc END,
      v_valor, (p_vencimento + make_interval(months => v_i - 1))::date, v_status,
      p_centro, 'manual', v_nat, v_notas, v_cat.id, v_forn, v_recorr)
    RETURNING id INTO v_id;

    v_ids := v_ids || v_id;
    IF v_status = 'previsto' THEN v_previstos := v_previstos + 1; END IF;
    PERFORM public._auditar(p_cliente, 'titulos_financeiros', v_id, 'criacao', NULL,
      (SELECT to_jsonb(t) FROM public.titulos_financeiros t WHERE t.id = v_id), v_detalhe);
  END LOOP;

  RETURN jsonb_build_object(
    'ids', to_jsonb(v_ids), 'quantidade', v_n, 'previstos', v_previstos, 'recorrencia_id', v_recorr,
    'fornecedor_id', v_forn, 'fornecedor_criado', v_forn_criado, 'natureza', v_nat);
END
$fn$;

-- ── 5. Oficializar previsão ──────────────────────────────────────────────────
-- Sem p_nota: a previsão vira conta em aberto com o valor real (e o
-- vencimento, se mudou). Com p_nota (do mesmo cliente):
--   • a nota já gerou as contas dela (tipo igual) → a previsão é dada como
--     realizada (cancelada, com a nota na observação e na auditoria) e as
--     contas da nota herdam categoria e centro que ainda não tenham — a nota
--     é a dívida de verdade e a previsão não pode contar duas vezes;
--   • a nota ainda não tem conta → a previsão vira a conta da nota (aberta,
--     ligada a ela, com o valor informado ou o total da nota).
CREATE OR REPLACE FUNCTION public.oficializar_titulo_previsto(
  p_cliente uuid,
  p_titulo uuid,
  p_valor numeric DEFAULT NULL,
  p_vencimento date DEFAULT NULL,
  p_nota uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_t         record;
  v_valor     numeric;
  v_venc      date;
  v_nota_id   uuid;
  v_numero    text;
  v_total     numeric;
  v_status    text;
  v_em_canon  boolean;
  v_em_legado boolean;
  v_rot       text;
  v_qtd       integer;
  v_herdados  integer := 0;
  r           record;
BEGIN
  PERFORM public._estoque_guarda_posse(p_cliente);
  SELECT t.* INTO v_t
    FROM public.titulos_financeiros t
   WHERE t.id = p_titulo AND t.client_id = p_cliente
     FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'previsão não encontrada' USING ERRCODE = 'P0002';
  END IF;
  IF v_t.status <> 'previsto' THEN
    RAISE EXCEPTION 'titulo_nao_previsto' USING ERRCODE = 'P0001', DETAIL = v_t.status;
  END IF;
  IF p_valor IS NOT NULL AND (p_valor <= 0 OR p_valor > 999999999) THEN
    RAISE EXCEPTION 'valor inválido' USING ERRCODE = '22023';
  END IF;
  IF p_vencimento IS NOT NULL AND (p_vencimento < DATE '2000-01-01' OR p_vencimento > DATE '2100-12-31') THEN
    RAISE EXCEPTION 'vencimento inválido' USING ERRCODE = '22023';
  END IF;
  v_venc := coalesce(p_vencimento, v_t.vencimento);

  IF p_nota IS NULL THEN
    v_valor := round(coalesce(p_valor, v_t.valor), 2);
    PERFORM set_config('agraas.auditoria_detalhe', left('Previsão oficializada'
      || CASE WHEN v_valor <> v_t.valor THEN ' · valor de ' || v_t.valor::text || ' para ' || v_valor::text ELSE '' END
      || CASE WHEN v_venc <> v_t.vencimento THEN ' · vencimento de ' || to_char(v_t.vencimento, 'DD/MM/YYYY')
                                                 || ' para ' || to_char(v_venc, 'DD/MM/YYYY') ELSE '' END, 300), true);
    UPDATE public.titulos_financeiros
       SET status = 'aberto', valor = v_valor, vencimento = v_venc
     WHERE id = p_titulo;
    PERFORM set_config('agraas.auditoria_detalhe', '', true);
    RETURN jsonb_build_object('modo', 'aberto', 'id', p_titulo, 'valor', v_valor, 'vencimento', v_venc);
  END IF;

  -- A nota: canônica (fiscal_invoices) ou do fluxo anterior (fiscal_notes); com
  -- a escrita dupla, o mesmo id pode estar nas duas.
  SELECT f.id, f.number, f.gross_value, f.status INTO v_nota_id, v_numero, v_total, v_status
    FROM public.fiscal_invoices f WHERE f.id = p_nota AND f.client_id = p_cliente;
  v_em_canon := FOUND;
  v_em_legado := EXISTS (SELECT 1 FROM public.fiscal_notes n WHERE n.id = p_nota AND n.client_id = p_cliente);
  IF NOT v_em_canon THEN
    IF NOT v_em_legado THEN
      RAISE EXCEPTION 'nota não encontrada nesta conta' USING ERRCODE = 'P0002';
    END IF;
    SELECT n.id, n.numero_nota, n.valor_total, n.status INTO v_nota_id, v_numero, v_total, v_status
      FROM public.fiscal_notes n WHERE n.id = p_nota AND n.client_id = p_cliente;
  END IF;
  IF v_status IN ('rejected','archived') THEN
    RAISE EXCEPTION 'a NF-e % foi rejeitada ou arquivada', coalesce(v_numero, 's/n') USING ERRCODE = '22023';
  END IF;
  v_rot := 'NF-e ' || coalesce(nullif(btrim(v_numero), ''), 's/n');
  PERFORM pg_advisory_xact_lock(hashtextextended('titulos-nota:' || v_nota_id::text, 0));

  SELECT count(*) INTO v_qtd
    FROM public.titulos_financeiros t
   WHERE t.client_id = p_cliente AND t.tipo = v_t.tipo AND t.status <> 'cancelado' AND t.id <> p_titulo
     AND (t.fiscal_invoice_id = v_nota_id OR t.fiscal_note_id = v_nota_id);

  IF v_qtd > 0 THEN
    PERFORM set_config('agraas.auditoria_detalhe',
      left('Previsão realizada pela ' || v_rot || ': as contas da nota substituem a previsão', 300), true);
    UPDATE public.titulos_financeiros
       SET status = 'cancelado',
           notas = left(concat_ws(' ', nullif(btrim(coalesce(notas, '')), ''), 'Realizada pela ' || v_rot || '.'), 1000)
     WHERE id = p_titulo;

    FOR r IN
      SELECT t.id, t.categoria_id, t.centro_custo_id
        FROM public.titulos_financeiros t
       WHERE t.client_id = p_cliente AND t.tipo = v_t.tipo AND t.status <> 'cancelado'
         AND (t.fiscal_invoice_id = v_nota_id OR t.fiscal_note_id = v_nota_id)
         AND ((t.categoria_id IS NULL AND v_t.categoria_id IS NOT NULL)
              OR (t.centro_custo_id IS NULL AND v_t.centro_custo_id IS NOT NULL))
         FOR UPDATE
    LOOP
      UPDATE public.titulos_financeiros
         SET categoria_id = coalesce(categoria_id, v_t.categoria_id),
             centro_custo_id = coalesce(centro_custo_id, v_t.centro_custo_id)
       WHERE id = r.id;
      PERFORM public._auditar(p_cliente, 'titulos_financeiros', r.id, 'alteracao',
        jsonb_build_object('categoria_id', r.categoria_id, 'centro_custo_id', r.centro_custo_id),
        jsonb_build_object('categoria_id', coalesce(r.categoria_id, v_t.categoria_id),
                           'centro_custo_id', coalesce(r.centro_custo_id, v_t.centro_custo_id)),
        left('Categoria e centro herdados da previsão "' || v_t.descricao || '" (' || v_rot || ')', 300));
      v_herdados := v_herdados + 1;
    END LOOP;
    PERFORM set_config('agraas.auditoria_detalhe', '', true);
    RETURN jsonb_build_object('modo', 'substituido', 'id', p_titulo, 'nota', v_rot,
                              'contas_da_nota', v_qtd, 'herdados', v_herdados);
  END IF;

  v_valor := round(coalesce(p_valor, nullif(v_total, 0), v_t.valor), 2);
  IF v_valor IS NULL OR v_valor <= 0 THEN
    RAISE EXCEPTION 'informe o valor' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('agraas.auditoria_detalhe', left('Previsão oficializada e ligada à ' || v_rot, 300), true);
  BEGIN
    UPDATE public.titulos_financeiros
       SET status = 'aberto', valor = v_valor, vencimento = v_venc,
           fiscal_invoice_id = CASE WHEN v_em_canon THEN v_nota_id END,
           fiscal_note_id = CASE WHEN v_em_legado THEN v_nota_id END
     WHERE id = p_titulo;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'a % já tem uma conta sem número de parcela: oficialize pelo valor', v_rot USING ERRCODE = '22023';
  END;
  PERFORM set_config('agraas.auditoria_detalhe', '', true);
  RETURN jsonb_build_object('modo', 'ligado', 'id', p_titulo, 'nota', v_rot, 'valor', v_valor, 'vencimento', v_venc);
END
$fn$;

-- ── 6. Estorno de baixa com motivo ───────────────────────────────────────────
-- O desfazer atual (UPDATE direto) não tem como levar o motivo para a
-- auditoria; aqui o motivo vai no detalhe do evento 'estorno' (trigger da 181).
CREATE OR REPLACE FUNCTION public.estornar_baixa_titulo(p_cliente uuid, p_titulo uuid, p_motivo text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_motivo text := nullif(btrim(regexp_replace(coalesce(p_motivo, ''), '\s+', ' ', 'g')), '');
  v_t      record;
BEGIN
  PERFORM public._estoque_guarda_posse(p_cliente);
  IF char_length(coalesce(v_motivo, '')) NOT BETWEEN 3 AND 300 THEN
    RAISE EXCEPTION 'estorno pede o motivo' USING ERRCODE = '22023';
  END IF;
  SELECT t.id, t.status, t.data_baixa, t.valor_baixa INTO v_t
    FROM public.titulos_financeiros t
   WHERE t.id = p_titulo AND t.client_id = p_cliente
     FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'título não encontrado' USING ERRCODE = 'P0002';
  END IF;
  IF v_t.status <> 'pago' THEN
    RAISE EXCEPTION 'titulo_nao_pago' USING ERRCODE = 'P0001', DETAIL = v_t.status;
  END IF;

  PERFORM set_config('agraas.auditoria_detalhe', left('Estorno: ' || v_motivo, 300), true);
  UPDATE public.titulos_financeiros
     SET status = 'aberto', data_baixa = NULL, valor_baixa = NULL, forma_pagamento = NULL, bank_account_id = NULL
   WHERE id = p_titulo;
  PERFORM set_config('agraas.auditoria_detalhe', '', true);

  RETURN jsonb_build_object('estornado', true, 'id', p_titulo,
                            'data_baixa_anterior', v_t.data_baixa, 'valor_baixa_anterior', v_t.valor_baixa);
END
$fn$;

-- ── 7. Privilégios ───────────────────────────────────────────────────────────
-- Funções do portal: authenticated (com guarda de posse); nunca anon.
REVOKE EXECUTE ON FUNCTION public.criar_titulo_avulso(uuid, text, text, numeric, date, uuid, uuid, text, text, uuid, text, integer, integer, boolean, text, boolean) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.oficializar_titulo_previsto(uuid, uuid, numeric, date, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.estornar_baixa_titulo(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.criar_titulo_avulso(uuid, text, text, numeric, date, uuid, uuid, text, text, uuid, text, integer, integer, boolean, text, boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.oficializar_titulo_previsto(uuid, uuid, numeric, date, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.estornar_baixa_titulo(uuid, uuid, text) TO authenticated, service_role;

-- Internas (rodam dentro das funções acima ou como trigger): ninguém chama direto.
REVOKE EXECUTE ON FUNCTION public._financeiro_fornecedor(uuid, text, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.tg_titulos_financeiros_regras() FROM PUBLIC, anon, authenticated;
-- Pura e sem dado; só não precisa estar exposta à sessão anônima.
REVOKE EXECUTE ON FUNCTION public.natureza_da_categoria(text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.natureza_da_categoria(text, text, text) TO authenticated, service_role;

-- Sessão anônima não lê nem grava contas (defesa em profundidade; a RLS já
-- barrava linhas, mas TRUNCATE não passa por RLS).
REVOKE ALL ON public.titulos_financeiros FROM anon;
-- Consistência pedida pelo ensaio da 176 (a RLS já barrava). Protegido para a
-- 183 não quebrar onde a 176 ainda não existe.
DO $$
BEGIN
  IF to_regclass('public.produto_apelidos') IS NOT NULL THEN
    REVOKE ALL ON public.produto_apelidos FROM anon;
  END IF;
END $$;

COMMENT ON COLUMN public.titulos_financeiros.categoria_id IS
  '183 (30/11/2026): categoria gerencial (181). Obrigatória em título sem nota criado a partir da 183 (trigger trg_titulos_regras).';
COMMENT ON COLUMN public.titulos_financeiros.fornecedor_id IS
  '183: fornecedor (suppliers) da conta a pagar; contraparte_nome guarda o nome por extenso.';
COMMENT ON COLUMN public.titulos_financeiros.recorrencia_id IS
  '183: agrupa os meses de uma conta recorrente ("repetir todo mês por N meses").';
COMMENT ON COLUMN public.titulos_financeiros.criado_por IS
  '183: auth.uid() de quem lançou. NULL = anterior à 183 ou gravado sem sessão (importação por service_role).';
COMMENT ON CONSTRAINT titulos_financeiros_status_check ON public.titulos_financeiros IS
  '183: previsto = lançamento previsto (fora de saldos, vencidos e resultado; entra destacado na projeção de caixa).';

COMMIT;
