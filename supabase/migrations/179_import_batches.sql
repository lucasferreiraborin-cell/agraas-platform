-- ============================================================================
-- 179 · Importação de animais em lote: import_batches + RPC tudo-ou-nada
-- ============================================================================
-- Origem: 1ª carga real da FSJBE (17/11/2026, docs/STATUS.md). O caminho
-- antigo (/migrar-dados → /api/migrate-animals) duplicou 1.209 de 1.810
-- animais e perdeu categoria, pesos, registro e genealogia, por três bugs:
--   1. o "já existe?" lia no máximo 1.000 linhas (limite do PostgREST);
--   2. sem trava nem chave por cliente, duas cargas simultâneas duplicavam;
--   3. linha a linha numa requisição só, cortada em ~300 s sem aviso — o
--      usuário reenviava.
--
-- Esta migration põe a escrita no banco, em blocos atômicos e conferidos:
--   · chave_codigo_animal(text): chave de comparação do código (maiúsculas,
--     sem espaços, sem zero à esquerda). Mesma regra de lib/importacao/codigo.ts.
--   · import_batches: um lote por arquivo — totais da prévia, status,
--     quem criou, conferência, desfeito_em.
--   · import_batch_itens: cada animal/pesagem tocado pelo lote, com o valor
--     anterior (antes) e o gravado (depois) — é o que permite DESFAZER e
--     CONFERIR (o banco relê o que ficou gravado e compara com a prévia).
--   · animals.import_batch_id / numero_registro / dados_importados (aditivo,
--     opcional): vínculo do animal criado com o lote; nº de registro; e os
--     campos da planilha sem coluna própria (ordem de parto, tipo, pasto,
--     lote alimentar, grau de sangue, pai/mãe que não estão no rebanho).
--   · RPCs SECURITY DEFINER (só authenticated/service_role):
--       iniciar_importacao      — abre o lote; recusa se já há outro em andamento
--       importar_animais_lote   — grava um bloco (≤ 500 linhas), tudo-ou-nada
--       conferir_importacao     — relê do banco; não bateu → desfaz sozinha
--       desfazer_importacao     — devolve o banco ao estado anterior ao lote
--       recalcular_scores_importacao — score dos animais do lote, em blocos
--
-- Concorrência: pg_advisory_xact_lock(179, hashtext(client_id)) em toda escrita
-- + índice parcial "um lote em andamento por cliente". O upsert é por
-- (client_id, chave do código) SEM depender de índice único — o índice só
-- entra na 180, depois da limpeza das cópias da FSJBE (D-11). Enquanto houver
-- cópias, a importação atualiza o cadastro MAIS ANTIGO de cada código e não
-- toca nas cópias (a prévia avisa quantos códigos estão repetidos na base).
--
-- Score: durante a carga o recálculo por linha fica adiado (flag local
-- app.agraas_adiar_score, lida por trigger_recalculate_score_v3) — 1.800
-- pesagens não disparam 1.800 recálculos com cascata. Depois da conferência a
-- tela chama recalcular_scores_importacao em blocos. Isso torna a 179
-- independente da 171 para GRAVAR; o recálculo do score só funciona com a 171
-- aplicada (sem ela, 42501 → o lote fica com score "pendente", nada quebra).
--
-- Guardas de posse: padrão da 167 (auth.uid() presente e lote de outro
-- cliente → forbidden; conta órfã com get_my_client_id() NULL também bloqueia).
-- EXECUTE revogado de PUBLIC/anon (auth.uid() NULL do anon não pode virar
-- "chamada interna").
--
-- Estado do banco em 25/11 (SELECT): authenticated tem statement_timeout 8 s
-- e o authenticator lock_timeout 8 s — por isso blocos de 200 linhas.
--
-- NÃO APLICAR sem ordem expressa do Lucas (regra de casa D-10).
-- Rollback: supabase/rollbacks/179_down.sql · Teste: supabase/tests/179_importacao.sql
-- ============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';

-- ── 1. Chave de comparação do código ────────────────────────────────────────
-- NFKC → tira espaço/tab/quebra/NBSP → maiúsculas → zero à esquerda de cada
-- número sai ("A0123/026" → "A123/26": o Excel come zero de célula numérica).
-- IMMUTABLE: entra em índice de expressão na 180.
CREATE OR REPLACE FUNCTION public.chave_codigo_animal(p_codigo text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 PARALLEL SAFE
AS $function$
  SELECT nullif(
           regexp_replace(
             upper(regexp_replace(normalize(coalesce(p_codigo, ''), NFKC),
                                  '[' || chr(32) || chr(9) || chr(10) || chr(11) || chr(12) || chr(13) || chr(160) || ']+',
                                  '', 'g')),
             '(^|[^0-9])0+([0-9])', '\1\2', 'g'),
           '')
$function$;

COMMENT ON FUNCTION public.chave_codigo_animal(text) IS
  '179 · Chave de comparação do código do animal (mesma regra de lib/importacao/codigo.ts#chaveCodigo).';

-- ── 2. Lotes de importação ───────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.import_batches (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id         uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  tipo              text NOT NULL DEFAULT 'animais' CHECK (tipo IN ('animais')),
  arquivo           text NOT NULL,
  formato           text,
  perfil            text,
  property_id       uuid REFERENCES public.properties(id) ON DELETE SET NULL,
  totais_previa     jsonb NOT NULL,
  totais_gravados   jsonb,
  conferencia       jsonb,
  blocos            jsonb NOT NULL DEFAULT '{}'::jsonb,
  linhas_recebidas  integer NOT NULL DEFAULT 0,
  status            text NOT NULL DEFAULT 'em_andamento'
                    CHECK (status IN ('em_andamento','concluida','desfeita','interrompida')),
  score_status      text NOT NULL DEFAULT 'aguardando' CHECK (score_status IN ('aguardando','ok','pendente')),
  scores_calculados integer NOT NULL DEFAULT 0,
  erro              text,
  criado_por        uuid,
  criado_por_email  text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  atualizado_em     timestamptz NOT NULL DEFAULT now(),
  concluido_em      timestamptz,
  desfeito_em       timestamptz,
  desfeito_por      uuid
);

-- Um lote em andamento por cliente: a 2ª carga simultânea é recusada no início.
CREATE UNIQUE INDEX IF NOT EXISTS import_batches_um_em_andamento
  ON public.import_batches (client_id) WHERE status = 'em_andamento';
CREATE INDEX IF NOT EXISTS import_batches_client_idx
  ON public.import_batches (client_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.import_batch_itens (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  batch_id    uuid NOT NULL REFERENCES public.import_batches(id) ON DELETE CASCADE,
  client_id   uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  tabela      text NOT NULL CHECK (tabela IN ('animals','weights')),
  registro_id uuid NOT NULL,
  acao        text NOT NULL CHECK (acao IN ('criado','atualizado','igual')),
  linha       integer,
  chave       text,
  antes       jsonb,
  depois      jsonb,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS import_batch_itens_batch_idx
  ON public.import_batch_itens (batch_id, tabela, acao);
CREATE INDEX IF NOT EXISTS import_batch_itens_registro_idx
  ON public.import_batch_itens (registro_id);

-- ── 3. animals: vínculo com o lote, registro e campos de origem (aditivo) ───
ALTER TABLE public.animals ADD COLUMN IF NOT EXISTS import_batch_id uuid
  REFERENCES public.import_batches(id) ON DELETE SET NULL;
ALTER TABLE public.animals ADD COLUMN IF NOT EXISTS numero_registro text;
ALTER TABLE public.animals ADD COLUMN IF NOT EXISTS dados_importados jsonb;
CREATE INDEX IF NOT EXISTS animals_import_batch_idx
  ON public.animals (import_batch_id) WHERE import_batch_id IS NOT NULL;

COMMENT ON COLUMN public.animals.import_batch_id IS '179 · Lote de importação que CRIOU o animal (null = cadastro manual/legado).';
COMMENT ON COLUMN public.animals.numero_registro IS '179 · Nº de registro genealógico (RGN/RGD) vindo da planilha.';
COMMENT ON COLUMN public.animals.dados_importados IS
  '179 · Campos da planilha de origem sem coluna própria (ordem de parto, tipo, situação, pasto, lote alimentar, grau de sangue, pai/mãe fora do rebanho). Não é exibido no passaporte público.';

-- ── 4. RLS: leitura pelo dono; escrita só pelas funções abaixo ──────────────
ALTER TABLE public.import_batches     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.import_batch_itens ENABLE ROW LEVEL SECURITY;

-- Admin enxerga todos (padrão 010) — as telas filtram por client_id.
DROP POLICY IF EXISTS import_batches_select ON public.import_batches;
CREATE POLICY import_batches_select ON public.import_batches FOR SELECT
  USING (is_admin() OR client_id = get_my_client_id());

DROP POLICY IF EXISTS import_batch_itens_select ON public.import_batch_itens;
CREATE POLICY import_batch_itens_select ON public.import_batch_itens FOR SELECT
  USING (is_admin() OR client_id = get_my_client_id());

-- Sem policy de INSERT/UPDATE/DELETE: nenhuma escrita direta pela API.
REVOKE ALL ON public.import_batches, public.import_batch_itens FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.import_batches, public.import_batch_itens FROM authenticated;

-- ── 5. Score adiável durante a carga ────────────────────────────────────────
-- Igual à definição viva (25/11) + a flag. Sem a flag, comportamento idêntico.
CREATE OR REPLACE FUNCTION public.trigger_recalculate_score_v3()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_animal_id uuid; v_record_id uuid;
BEGIN
  -- 179: importação em lote liga a flag local e recalcula no fim, em blocos.
  IF coalesce(current_setting('app.agraas_adiar_score', true), '') = 'on' THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  IF TG_OP = 'DELETE' THEN
    v_animal_id := OLD.animal_id; v_record_id := OLD.id;
  ELSE
    v_animal_id := NEW.animal_id; v_record_id := NEW.id;
  END IF;
  IF v_animal_id IS NOT NULL THEN
    PERFORM public.calculate_agraas_score_v3(v_animal_id, TG_TABLE_NAME, v_record_id, TG_OP);
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$function$;

-- ── 6. Guarda de posse + trava (interno) ────────────────────────────────────
CREATE OR REPLACE FUNCTION public._importacao_posse(p_batch uuid, p_travar boolean DEFAULT true)
 RETURNS public.import_batches
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_b public.import_batches;
BEGIN
  SELECT * INTO v_b FROM public.import_batches WHERE id = p_batch;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'importacao_nao_encontrada';
  END IF;

  -- ── GUARD DE POSSE (padrão 167) ──
  -- Sem JWT de usuário (auth.uid() NULL) só chega aqui chamada interna
  -- (service_role); com JWT, lote de outro cliente bloqueia — inclusive a conta
  -- órfã, cujo get_my_client_id() é NULL.
  IF auth.uid() IS NOT NULL AND NOT public.is_admin()
     AND v_b.client_id IS DISTINCT FROM public.get_my_client_id() THEN
    RAISE EXCEPTION 'forbidden: cross-tenant access';
  END IF;

  IF p_travar THEN
    -- Uma escrita de importação por cliente por vez (bloco, conferência, desfazer).
    PERFORM pg_advisory_xact_lock(179, hashtext(v_b.client_id::text));
    SELECT * INTO v_b FROM public.import_batches WHERE id = p_batch FOR UPDATE;
  END IF;
  RETURN v_b;
END;
$function$;

-- ── 7. Abrir o lote ─────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.iniciar_importacao(
  p_arquivo text,
  p_totais_previa jsonb,
  p_formato text DEFAULT NULL,
  p_perfil text DEFAULT NULL,
  p_property_id uuid DEFAULT NULL,
  p_tipo text DEFAULT 'animais'
)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_client uuid := public.get_my_client_id();
  v_chaves text[];
  v_outro  record;
  v_id     uuid;
BEGIN
  IF v_client IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'sem_cliente';
  END IF;
  IF p_tipo IS DISTINCT FROM 'animais' THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'tipo_invalido';
  END IF;
  IF nullif(btrim(p_arquivo), '') IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'previa_invalida', DETAIL = 'arquivo sem nome';
  END IF;

  -- Os totais da prévia têm EXATAMENTE as chaves que _importacao_totais()
  -- devolve — chave a mais viraria "divergência" e desfaria a carga.
  IF p_totais_previa IS NULL OR jsonb_typeof(p_totais_previa) <> 'object' THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'previa_invalida', DETAIL = 'totais ausentes';
  END IF;
  SELECT array_agg(k ORDER BY k) INTO v_chaves FROM jsonb_object_keys(p_totais_previa) AS k;
  IF v_chaves IS DISTINCT FROM ARRAY['com_mae','com_pai','existentes','femeas','linhas_validas','machos',
                                     'novos','pesagens','por_categoria','sem_sexo','soma_peso_kg'] THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'previa_invalida', DETAIL = 'chaves dos totais';
  END IF;
  IF jsonb_typeof(p_totais_previa -> 'por_categoria') <> 'object'
     OR (p_totais_previa ->> 'linhas_validas')::numeric NOT BETWEEN 1 AND 20000 THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'previa_invalida', DETAIL = 'linhas_validas fora de 1..20000';
  END IF;

  IF p_property_id IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM public.properties WHERE id = p_property_id AND client_id = v_client) THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'propriedade_invalida';
  END IF;

  PERFORM pg_advisory_xact_lock(179, hashtext(v_client::text));

  -- Lote parado há 10 min (aba fechada no meio) deixa de bloquear; os dados
  -- parciais continuam no histórico, com Desfazer.
  UPDATE public.import_batches
     SET status = 'interrompida', atualizado_em = now(),
         erro = coalesce(erro, 'sem atividade por 10 minutos — gravação parcial')
   WHERE client_id = v_client AND status = 'em_andamento'
     AND atualizado_em < now() - interval '10 minutes';

  SELECT id, arquivo, created_at INTO v_outro
    FROM public.import_batches
   WHERE client_id = v_client AND status = 'em_andamento'
   LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'importacao_em_andamento',
      DETAIL = v_outro.arquivo,
      HINT = to_char(v_outro.created_at AT TIME ZONE 'America/Sao_Paulo', 'HH24:MI');
  END IF;

  INSERT INTO public.import_batches (client_id, tipo, arquivo, formato, perfil, property_id,
                                     totais_previa, criado_por, criado_por_email)
  VALUES (v_client, p_tipo, left(btrim(p_arquivo), 200), left(p_formato, 20), left(p_perfil, 40), p_property_id,
          p_totais_previa, auth.uid(), left(auth.jwt() ->> 'email', 200))
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$function$;

-- ── 8. Gravar um bloco (tudo-ou-nada) ───────────────────────────────────────
-- p_linhas: lista de objetos (lib/importacao/tipos.ts#LinhaRpc). p_bloco:
-- número do bloco — reenvio do mesmo número devolve o resultado já gravado.
CREATE OR REPLACE FUNCTION public.importar_animais_lote(p_batch uuid, p_linhas jsonb, p_bloco integer DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_b                 public.import_batches;
  v_n                 integer;
  v_ruim              text;
  v_criados           integer := 0;
  v_atualizados       integer := 0;
  v_iguais            integer := 0;
  v_pes_criadas       integer := 0;
  v_pes_atualizadas   integer := 0;
  v_pes_iguais        integer := 0;
  v_pais              integer := 0;
  v_maes              integer := 0;
  v_res               jsonb;
BEGIN
  v_b := public._importacao_posse(p_batch, true);

  IF v_b.status <> 'em_andamento' THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'importacao_encerrada', DETAIL = v_b.status;
  END IF;

  -- Idempotência: bloco já gravado (resposta perdida na rede)
  IF p_bloco IS NOT NULL AND v_b.blocos ? p_bloco::text THEN
    RETURN (v_b.blocos -> p_bloco::text) || jsonb_build_object('repetido', true);
  END IF;

  IF p_linhas IS NULL OR jsonb_typeof(p_linhas) <> 'array' THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'bloco_invalido', DETAIL = 'linhas não é uma lista';
  END IF;
  v_n := jsonb_array_length(p_linhas);
  IF v_n = 0 OR v_n > 500 THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'bloco_invalido', DETAIL = format('%s linhas (aceita de 1 a 500)', v_n);
  END IF;

  -- Pesagens desta carga não disparam score linha a linha (ver cabeçalho).
  PERFORM set_config('app.agraas_adiar_score', 'on', true);

  DROP TABLE IF EXISTS pg_temp._imp179;
  CREATE TEMP TABLE _imp179 ON COMMIT DROP AS
  SELECT r.linha,
         btrim(r.codigo)                              AS codigo,
         public.chave_codigo_animal(r.codigo)         AS chave,
         nullif(btrim(r.nome), '')                    AS nome,
         nullif(btrim(r.numero_registro), '')         AS numero_registro,
         r.sexo,
         r.nascimento,
         nullif(btrim(r.raca), '')                    AS raca,
         nullif(btrim(r.categoria), '')               AS categoria,
         r.status,
         r.peso_nascer,
         nullif(btrim(r.observacoes), '')             AS observacoes,
         public.chave_codigo_animal(r.pai_codigo)     AS pai_chave,
         public.chave_codigo_animal(r.mae_codigo)     AS mae_chave,
         r.peso,
         r.data_peso,
         nullif(r.extras, '{}'::jsonb)                AS extras,
         NULL::uuid AS animal_id,
         NULL::text AS acao,
         NULL::uuid AS sire_id,
         NULL::uuid AS dam_id
    FROM jsonb_to_recordset(p_linhas) AS r(
      linha integer, codigo text, nome text, numero_registro text, sexo text, nascimento date,
      raca text, categoria text, status text, peso_nascer numeric, observacoes text,
      pai_codigo text, mae_codigo text, peso numeric, data_peso date, extras jsonb);

  -- Validação de defesa (a prévia já validou; aqui é o banco que não confia).
  SELECT string_agg(DISTINCT motivo, '; ') INTO v_ruim FROM (
    SELECT 'linha ' || coalesce(linha::text, '?') || ': sem código' AS motivo FROM pg_temp._imp179 WHERE chave IS NULL
    UNION ALL SELECT 'código repetido no bloco: ' || chave FROM pg_temp._imp179 WHERE chave IS NOT NULL GROUP BY chave HAVING count(*) > 1
    UNION ALL SELECT 'linha ' || linha || ': sexo inválido' FROM pg_temp._imp179 WHERE sexo IS NOT NULL AND sexo NOT IN ('Male','Female')
    UNION ALL SELECT 'linha ' || linha || ': situação inválida' FROM pg_temp._imp179 WHERE status IS NOT NULL AND status NOT IN ('active','inactive','sold','slaughtered')
    UNION ALL SELECT 'linha ' || linha || ': peso inválido' FROM pg_temp._imp179 WHERE peso IS NOT NULL AND (peso <= 0 OR peso > 2000 OR data_peso IS NULL)
    UNION ALL SELECT 'linha ' || linha || ': peso ao nascer inválido' FROM pg_temp._imp179 WHERE peso_nascer IS NOT NULL AND (peso_nascer <= 0 OR peso_nascer > 100)
    UNION ALL SELECT 'linha ' || linha || ': data no futuro' FROM pg_temp._imp179 WHERE nascimento > current_date + 1 OR data_peso > current_date + 1
    UNION ALL SELECT 'linha ' || linha || ': texto longo demais' FROM pg_temp._imp179
              WHERE length(codigo) > 60 OR length(nome) > 120 OR length(numero_registro) > 60
                 OR length(raca) > 60 OR length(categoria) > 60 OR length(observacoes) > 1000
    UNION ALL SELECT 'linha ' || linha || ': extras inválido' FROM pg_temp._imp179
              WHERE extras IS NOT NULL AND (jsonb_typeof(extras) <> 'object' OR pg_column_size(extras) > 4000)
    UNION ALL SELECT 'código já gravado em outro bloco desta importação: ' || t.chave FROM pg_temp._imp179 t
              WHERE EXISTS (SELECT 1 FROM public.import_batch_itens i
                             WHERE i.batch_id = p_batch AND i.tabela = 'animals' AND i.chave = t.chave)
  ) x;
  IF v_ruim IS NOT NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'bloco_invalido', DETAIL = left(v_ruim, 600);
  END IF;

  -- Já cadastrados: o cadastro MAIS ANTIGO de cada chave (cópias da D-11 ficam
  -- intocadas até a limpeza).
  UPDATE pg_temp._imp179 t
     SET animal_id = e.id
    FROM (SELECT DISTINCT ON (k.chave) k.chave, k.id
            FROM (SELECT public.chave_codigo_animal(a.internal_code) AS chave, a.id, a.created_at
                    FROM public.animals a
                   WHERE a.client_id = v_b.client_id) k
           WHERE k.chave IN (SELECT chave FROM pg_temp._imp179)
           ORDER BY k.chave, k.created_at NULLS LAST, k.id) e
   WHERE e.chave = t.chave;

  -- Novos
  WITH novos AS (
    INSERT INTO public.animals (client_id, internal_code, nickname, numero_registro, sex, birth_date, breed,
                                category, status, birth_weight, notes, current_property_id,
                                dados_importados, import_batch_id)
    SELECT v_b.client_id, t.codigo, t.nome, t.numero_registro, t.sexo, t.nascimento, t.raca,
           t.categoria, coalesce(t.status, 'active'), t.peso_nascer, t.observacoes, v_b.property_id,
           t.extras, p_batch
      FROM pg_temp._imp179 t
     WHERE t.animal_id IS NULL
    RETURNING id, public.chave_codigo_animal(internal_code) AS chave
  )
  UPDATE pg_temp._imp179 t SET animal_id = n.id, acao = 'criado'
    FROM novos n WHERE n.chave = t.chave;
  GET DIAGNOSTICS v_criados = ROW_COUNT;

  -- Genealogia: pai/mãe pelo cadastro mais antigo da chave (pais vêm antes dos
  -- filhos na ordem dos blocos — lib/importacao/processar.ts#ordenarPaisPrimeiro).
  UPDATE pg_temp._imp179 t SET sire_id = p.id
    FROM (SELECT DISTINCT ON (k.chave) k.chave, k.id
            FROM (SELECT public.chave_codigo_animal(a.internal_code) AS chave, a.id, a.created_at
                    FROM public.animals a WHERE a.client_id = v_b.client_id) k
           WHERE k.chave IN (SELECT pai_chave FROM pg_temp._imp179 WHERE pai_chave IS NOT NULL)
           ORDER BY k.chave, k.created_at NULLS LAST, k.id) p
   WHERE t.pai_chave = p.chave AND p.id <> t.animal_id;

  UPDATE pg_temp._imp179 t SET dam_id = m.id
    FROM (SELECT DISTINCT ON (k.chave) k.chave, k.id
            FROM (SELECT public.chave_codigo_animal(a.internal_code) AS chave, a.id, a.created_at
                    FROM public.animals a WHERE a.client_id = v_b.client_id) k
           WHERE k.chave IN (SELECT mae_chave FROM pg_temp._imp179 WHERE mae_chave IS NOT NULL)
           ORDER BY k.chave, k.created_at NULLS LAST, k.id) m
   WHERE t.mae_chave = m.chave AND m.id <> t.animal_id;

  SELECT count(*) FILTER (WHERE sire_id IS NOT NULL), count(*) FILTER (WHERE dam_id IS NOT NULL)
    INTO v_pais, v_maes FROM pg_temp._imp179;

  UPDATE public.animals a
     SET sire_animal_id = coalesce(t.sire_id, a.sire_animal_id),
         dam_animal_id  = coalesce(t.dam_id, a.dam_animal_id)
    FROM pg_temp._imp179 t
   WHERE t.acao = 'criado' AND a.id = t.animal_id
     AND (t.sire_id IS NOT NULL OR t.dam_id IS NOT NULL);

  INSERT INTO public.import_batch_itens (batch_id, client_id, tabela, registro_id, acao, linha, chave, depois)
  SELECT p_batch, v_b.client_id, 'animals', t.animal_id, 'criado', t.linha, t.chave,
         jsonb_strip_nulls(jsonb_build_object(
           'internal_code', t.codigo, 'nickname', t.nome, 'numero_registro', t.numero_registro,
           'sex', t.sexo, 'birth_date', t.nascimento, 'breed', t.raca, 'category', t.categoria,
           'status', coalesce(t.status, 'active'), 'birth_weight', t.peso_nascer, 'notes', t.observacoes,
           'current_property_id', v_b.property_id, 'sire_animal_id', t.sire_id, 'dam_animal_id', t.dam_id,
           'dados_importados', t.extras))
    FROM pg_temp._imp179 t WHERE t.acao = 'criado';

  -- Já cadastrados: o que a planilha informa sobrescreve; vazio não apaga.
  -- Vendido/abatido não volta a ativo por planilha. Propriedade só preenche vazio.
  DROP TABLE IF EXISTS pg_temp._imp179_dif;
  CREATE TEMP TABLE _imp179_dif ON COMMIT DROP AS
  SELECT t.animal_id, t.linha, t.chave, n.novo, d.antes
    FROM pg_temp._imp179 t
    JOIN public.animals a ON a.id = t.animal_id
    CROSS JOIN LATERAL (
      SELECT jsonb_strip_nulls(jsonb_build_object(
        'nickname', t.nome, 'numero_registro', t.numero_registro, 'sex', t.sexo,
        'birth_date', t.nascimento, 'breed', t.raca, 'category', t.categoria,
        'status', CASE WHEN lower(coalesce(a.status, '')) IN ('sold','vendido','slaughtered','abatido')
                            AND coalesce(t.status, 'active') NOT IN ('sold','slaughtered')
                       THEN NULL ELSE t.status END,
        'birth_weight', t.peso_nascer, 'notes', t.observacoes,
        'current_property_id', CASE WHEN a.current_property_id IS NULL THEN v_b.property_id END,
        'sire_animal_id', t.sire_id, 'dam_animal_id', t.dam_id,
        'dados_importados', CASE WHEN t.extras IS NOT NULL
                                 THEN coalesce(a.dados_importados, '{}'::jsonb) || t.extras END
      )) AS novo) n
    CROSS JOIN LATERAL (
      SELECT coalesce(jsonb_object_agg(e.key, coalesce(to_jsonb(a) -> e.key, 'null'::jsonb)), '{}'::jsonb) AS antes
        FROM jsonb_each(n.novo) AS e
       WHERE (to_jsonb(a) -> e.key) IS DISTINCT FROM e.value) d
   WHERE t.acao IS NULL;

  INSERT INTO public.import_batch_itens (batch_id, client_id, tabela, registro_id, acao, linha, chave, antes, depois)
  SELECT p_batch, v_b.client_id, 'animals', d.animal_id,
         CASE WHEN d.antes = '{}'::jsonb THEN 'igual' ELSE 'atualizado' END,
         d.linha, d.chave, nullif(d.antes, '{}'::jsonb), d.novo
    FROM pg_temp._imp179_dif d;

  SELECT count(*) FILTER (WHERE antes = '{}'::jsonb), count(*) FILTER (WHERE antes <> '{}'::jsonb)
    INTO v_iguais, v_atualizados FROM pg_temp._imp179_dif;

  UPDATE public.animals a SET
    nickname            = CASE WHEN d.antes ? 'nickname'            THEN d.novo ->> 'nickname'                    ELSE a.nickname END,
    numero_registro     = CASE WHEN d.antes ? 'numero_registro'     THEN d.novo ->> 'numero_registro'             ELSE a.numero_registro END,
    sex                 = CASE WHEN d.antes ? 'sex'                 THEN d.novo ->> 'sex'                         ELSE a.sex END,
    birth_date          = CASE WHEN d.antes ? 'birth_date'          THEN (d.novo ->> 'birth_date')::date          ELSE a.birth_date END,
    breed               = CASE WHEN d.antes ? 'breed'               THEN d.novo ->> 'breed'                       ELSE a.breed END,
    category            = CASE WHEN d.antes ? 'category'            THEN d.novo ->> 'category'                    ELSE a.category END,
    status              = CASE WHEN d.antes ? 'status'              THEN d.novo ->> 'status'                      ELSE a.status END,
    birth_weight        = CASE WHEN d.antes ? 'birth_weight'        THEN (d.novo ->> 'birth_weight')::numeric     ELSE a.birth_weight END,
    notes               = CASE WHEN d.antes ? 'notes'               THEN d.novo ->> 'notes'                       ELSE a.notes END,
    current_property_id = CASE WHEN d.antes ? 'current_property_id' THEN (d.novo ->> 'current_property_id')::uuid ELSE a.current_property_id END,
    sire_animal_id      = CASE WHEN d.antes ? 'sire_animal_id'      THEN (d.novo ->> 'sire_animal_id')::uuid      ELSE a.sire_animal_id END,
    dam_animal_id       = CASE WHEN d.antes ? 'dam_animal_id'       THEN (d.novo ->> 'dam_animal_id')::uuid       ELSE a.dam_animal_id END,
    dados_importados    = CASE WHEN d.antes ? 'dados_importados'    THEN d.novo -> 'dados_importados'             ELSE a.dados_importados END
    FROM pg_temp._imp179_dif d
   WHERE a.id = d.animal_id AND d.antes <> '{}'::jsonb;

  -- Pesagens: uma por (animal, data). Mesmo peso já gravado = igual; peso
  -- diferente na mesma data = atualiza (o anterior vai para o item, para desfazer).
  DROP TABLE IF EXISTS pg_temp._imp179_pes;
  CREATE TEMP TABLE _imp179_pes ON COMMIT DROP AS
  SELECT t.linha, t.chave, t.animal_id, t.peso, t.data_peso,
         w.id AS weight_id, w.weight AS peso_atual, NULL::text AS acao
    FROM pg_temp._imp179 t
    LEFT JOIN LATERAL (SELECT w.id, w.weight FROM public.weights w
                        WHERE w.animal_id = t.animal_id AND w.weighing_date = t.data_peso
                        ORDER BY w.created_at NULLS LAST, w.id LIMIT 1) w ON true
   WHERE t.peso IS NOT NULL;

  WITH ins AS (
    INSERT INTO public.weights (animal_id, weight, weighing_date, notes)
    SELECT p.animal_id, p.peso, p.data_peso, left('Importação: ' || v_b.arquivo, 200)
      FROM pg_temp._imp179_pes p WHERE p.weight_id IS NULL
    RETURNING id, animal_id
  )
  UPDATE pg_temp._imp179_pes p SET weight_id = i.id, acao = 'criado'
    FROM ins i WHERE i.animal_id = p.animal_id AND p.weight_id IS NULL;

  UPDATE pg_temp._imp179_pes
     SET acao = CASE WHEN peso_atual = peso THEN 'igual' ELSE 'atualizado' END
   WHERE acao IS NULL;

  UPDATE public.weights w SET weight = p.peso
    FROM pg_temp._imp179_pes p
   WHERE p.acao = 'atualizado' AND w.id = p.weight_id;

  INSERT INTO public.import_batch_itens (batch_id, client_id, tabela, registro_id, acao, linha, chave, antes, depois)
  SELECT p_batch, v_b.client_id, 'weights', p.weight_id, p.acao, p.linha, p.chave,
         CASE WHEN p.acao = 'atualizado' THEN jsonb_build_object('weight', p.peso_atual) END,
         jsonb_build_object('animal_id', p.animal_id, 'weight', p.peso, 'weighing_date', p.data_peso)
    FROM pg_temp._imp179_pes p;

  SELECT count(*) FILTER (WHERE acao = 'criado'), count(*) FILTER (WHERE acao = 'atualizado'),
         count(*) FILTER (WHERE acao = 'igual')
    INTO v_pes_criadas, v_pes_atualizadas, v_pes_iguais FROM pg_temp._imp179_pes;

  v_res := jsonb_build_object(
    'bloco', p_bloco, 'linhas', v_n, 'criados', v_criados, 'atualizados', v_atualizados, 'iguais', v_iguais,
    'pesagens_criadas', v_pes_criadas, 'pesagens_atualizadas', v_pes_atualizadas, 'pesagens_iguais', v_pes_iguais,
    'pais', v_pais, 'maes', v_maes);

  UPDATE public.import_batches
     SET blocos = CASE WHEN p_bloco IS NULL THEN blocos ELSE blocos || jsonb_build_object(p_bloco::text, v_res) END,
         linhas_recebidas = linhas_recebidas + v_n,
         atualizado_em = now()
   WHERE id = p_batch;

  RETURN v_res;
END;
$function$;

-- ── 9. Totais relidos do banco (interno) ────────────────────────────────────
-- Mesmas chaves de lib/importacao/tipos.ts#TotaisImportacao, contadas sobre o
-- que FICOU gravado (valor atual da linha), não sobre o que a função achou que
-- gravou. campos_divergentes = campo da planilha ≠ valor atual no banco.
CREATE OR REPLACE FUNCTION public._importacao_totais(p_batch uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  WITH ia AS (
    SELECT i.acao, i.depois, a.id AS a_id, a.sex, a.category, a.sire_animal_id, a.dam_animal_id,
           a.import_batch_id, to_jsonb(a) AS aj
      FROM public.import_batch_itens i
      LEFT JOIN public.animals a ON a.id = i.registro_id
     WHERE i.batch_id = p_batch AND i.tabela = 'animals'
  ), iw AS (
    SELECT i.depois, w.id AS w_id, w.weight, w.weighing_date
      FROM public.import_batch_itens i
      LEFT JOIN public.weights w ON w.id = i.registro_id
     WHERE i.batch_id = p_batch AND i.tabela = 'weights'
  )
  SELECT jsonb_build_object(
    'linhas_validas', (SELECT count(*) FROM ia),
    'novos',          (SELECT count(*) FROM ia WHERE acao = 'criado' AND import_batch_id = p_batch),
    'existentes',     (SELECT count(*) FROM ia WHERE acao IN ('atualizado','igual') AND a_id IS NOT NULL),
    'machos',         (SELECT count(*) FROM ia WHERE depois ? 'sex' AND sex = 'Male'),
    'femeas',         (SELECT count(*) FROM ia WHERE depois ? 'sex' AND sex = 'Female'),
    'sem_sexo',       (SELECT count(*) FROM ia WHERE a_id IS NOT NULL AND NOT (coalesce(depois, '{}'::jsonb) ? 'sex')),
    'por_categoria',  (SELECT coalesce(jsonb_object_agg(category, n), '{}'::jsonb)
                         FROM (SELECT category, count(*) AS n FROM ia
                                WHERE depois ? 'category' AND category IS NOT NULL
                                GROUP BY category) c),
    'pesagens',       (SELECT count(*) FROM iw WHERE w_id IS NOT NULL),
    'soma_peso_kg',   (SELECT coalesce(round(sum(weight), 2), 0) FROM iw),
    'com_pai',        (SELECT count(*) FROM ia WHERE depois ? 'sire_animal_id'
                                                 AND sire_animal_id = (depois ->> 'sire_animal_id')::uuid),
    'com_mae',        (SELECT count(*) FROM ia WHERE depois ? 'dam_animal_id'
                                                 AND dam_animal_id = (depois ->> 'dam_animal_id')::uuid),
    'campos_divergentes',
        (SELECT count(*) FROM ia
           CROSS JOIN LATERAL jsonb_each(coalesce(ia.depois, '{}'::jsonb)) AS e(k, v)
          WHERE ia.a_id IS NULL
             OR CASE WHEN e.k = 'dados_importados'
                     THEN NOT (coalesce(ia.aj -> 'dados_importados', '{}'::jsonb) @> e.v)
                     ELSE (ia.aj -> e.k) IS DISTINCT FROM e.v END)
      + (SELECT count(*) FROM iw
          WHERE w_id IS NULL
             OR weight IS DISTINCT FROM (depois ->> 'weight')::numeric
             OR weighing_date IS DISTINCT FROM (depois ->> 'weighing_date')::date)
  );
$function$;

-- ── 10. Desfazer (interno): devolve o banco ao estado anterior ao lote ──────
CREATE OR REPLACE FUNCTION public._importacao_desfazer(p_b public.import_batches)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_bloqueios        text;
  v_pes_removidas    integer := 0;
  v_pes_restauradas  integer := 0;
  v_restaurados      integer := 0;
  v_mantidos         integer := 0;
  v_removidos        integer := 0;
BEGIN
  PERFORM set_config('app.agraas_adiar_score', 'on', true);

  DROP TABLE IF EXISTS pg_temp._imp179_criados;
  CREATE TEMP TABLE _imp179_criados ON COMMIT DROP AS
  SELECT i.registro_id AS id
    FROM public.import_batch_itens i
    JOIN public.animals a ON a.id = i.registro_id AND a.import_batch_id = p_b.id
   WHERE i.batch_id = p_b.id AND i.tabela = 'animals' AND i.acao = 'criado';

  -- Animal criado pelo lote que já recebeu registro de outra origem não é
  -- apagado em silêncio: o desfazer inteiro para e diz o quê.
  SELECT string_agg(format('%s (%s)', t, n), ', ') INTO v_bloqueios FROM (
    SELECT 'aplicações' AS t, count(*) AS n FROM public.applications x WHERE x.animal_id IN (SELECT id FROM pg_temp._imp179_criados)
    UNION ALL SELECT 'vendas', count(*) FROM public.sales x WHERE x.animal_id IN (SELECT id FROM pg_temp._imp179_criados)
    UNION ALL SELECT 'abates', count(*) FROM public.slaughter_records x WHERE x.animal_id IN (SELECT id FROM pg_temp._imp179_criados)
    UNION ALL SELECT 'selos', count(*) FROM public.animal_seals x WHERE x.animal_id IN (SELECT id FROM pg_temp._imp179_criados)
    UNION ALL SELECT 'lotes de embarque', count(*) FROM public.batch_lot_animals x WHERE x.animal_id IN (SELECT id FROM pg_temp._imp179_criados)
    UNION ALL SELECT 'pesagens antigas', count(*) FROM public.weight_records x WHERE x.animal_id IN (SELECT id FROM pg_temp._imp179_criados)
    UNION ALL SELECT 'RFID', count(*) FROM public.animal_rfids x WHERE x.animal_id IN (SELECT id FROM pg_temp._imp179_criados)
    UNION ALL SELECT 'eventos', count(*) FROM public.events x WHERE x.animal_id IN (SELECT id FROM pg_temp._imp179_criados)
    UNION ALL SELECT 'movimentações', count(*) FROM public.animal_movements x WHERE x.animal_id IN (SELECT id FROM pg_temp._imp179_criados)
    UNION ALL SELECT 'lotes', count(*) FROM public.animal_lot_assignments x WHERE x.animal_id IN (SELECT id FROM pg_temp._imp179_criados)
    UNION ALL SELECT 'fotos', count(*) FROM public.animal_photos x WHERE x.animal_id IN (SELECT id FROM pg_temp._imp179_criados)
    UNION ALL SELECT 'partos', count(*) FROM public.births x
              WHERE x.dam_animal_id IN (SELECT id FROM pg_temp._imp179_criados)
                 OR x.calf_animal_id IN (SELECT id FROM pg_temp._imp179_criados)
                 OR x.sire_animal_id IN (SELECT id FROM pg_temp._imp179_criados)
    UNION ALL SELECT 'coberturas', count(*) FROM public.coverings x
              WHERE x.dam_animal_id IN (SELECT id FROM pg_temp._imp179_criados)
                 OR x.sire_animal_id IN (SELECT id FROM pg_temp._imp179_criados)
    UNION ALL SELECT 'custos', count(*) FROM public.cost_records x WHERE x.animal_id IN (SELECT id FROM pg_temp._imp179_criados)
    UNION ALL SELECT 'itens de nota fiscal', count(*) FROM public.fiscal_invoice_items x WHERE x.linked_animal_id IN (SELECT id FROM pg_temp._imp179_criados)
    UNION ALL SELECT 'anúncios', count(*) FROM public.marketplace_listings x WHERE x.animal_id IN (SELECT id FROM pg_temp._imp179_criados)
    UNION ALL SELECT 'certificações lançadas à mão', count(*) FROM public.animal_certifications x
              WHERE x.animal_id IN (SELECT id FROM pg_temp._imp179_criados)
                AND x.certification_code NOT IN ('ORIGEM_ESTRUTURADA','SANIDADE_COMPLETA','CADEIA_CONTINUA','PREMIUM')
    UNION ALL SELECT 'pesagens lançadas depois', count(*) FROM public.weights w
              WHERE w.animal_id IN (SELECT id FROM pg_temp._imp179_criados)
                AND NOT EXISTS (SELECT 1 FROM public.import_batch_itens i
                                 WHERE i.batch_id = p_b.id AND i.tabela = 'weights' AND i.registro_id = w.id)
    UNION ALL SELECT 'filhos cadastrados fora desta importação', count(*) FROM public.animals f
              WHERE (f.sire_animal_id IN (SELECT id FROM pg_temp._imp179_criados)
                     OR f.dam_animal_id IN (SELECT id FROM pg_temp._imp179_criados))
                AND NOT EXISTS (SELECT 1 FROM public.import_batch_itens i
                                 WHERE i.batch_id = p_b.id AND i.tabela = 'animals' AND i.registro_id = f.id)
  ) b WHERE n > 0;

  IF v_bloqueios IS NOT NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'desfazer_bloqueado', DETAIL = v_bloqueios;
  END IF;

  -- 1. Pesagens criadas pelo lote
  DELETE FROM public.weights w
   USING public.import_batch_itens i
   WHERE i.batch_id = p_b.id AND i.tabela = 'weights' AND i.acao = 'criado' AND w.id = i.registro_id;
  GET DIAGNOSTICS v_pes_removidas = ROW_COUNT;

  -- 2. Pesagens que o lote alterou: volta o peso anterior se ninguém mexeu depois
  UPDATE public.weights w SET weight = (i.antes ->> 'weight')::numeric
    FROM public.import_batch_itens i
   WHERE i.batch_id = p_b.id AND i.tabela = 'weights' AND i.acao = 'atualizado' AND w.id = i.registro_id
     AND w.weight = (i.depois ->> 'weight')::numeric;
  GET DIAGNOSTICS v_pes_restauradas = ROW_COUNT;

  -- 3. Animais que o lote alterou: campo a campo, só onde o valor atual ainda
  -- é o que a importação gravou (edição feita depois é mantida e contada).
  SELECT count(*) INTO v_mantidos
    FROM public.import_batch_itens i
    JOIN public.animals a ON a.id = i.registro_id
    CROSS JOIN LATERAL jsonb_object_keys(i.antes) AS k
   WHERE i.batch_id = p_b.id AND i.tabela = 'animals' AND i.acao = 'atualizado'
     AND (to_jsonb(a) -> k) IS DISTINCT FROM (i.depois -> k);

  UPDATE public.animals a SET
    nickname            = CASE WHEN i.antes ? 'nickname'            AND to_jsonb(a.nickname)            IS NOT DISTINCT FROM i.depois -> 'nickname'            THEN i.antes ->> 'nickname'                    ELSE a.nickname END,
    numero_registro     = CASE WHEN i.antes ? 'numero_registro'     AND to_jsonb(a.numero_registro)     IS NOT DISTINCT FROM i.depois -> 'numero_registro'     THEN i.antes ->> 'numero_registro'             ELSE a.numero_registro END,
    sex                 = CASE WHEN i.antes ? 'sex'                 AND to_jsonb(a.sex)                 IS NOT DISTINCT FROM i.depois -> 'sex'                 THEN i.antes ->> 'sex'                         ELSE a.sex END,
    birth_date          = CASE WHEN i.antes ? 'birth_date'          AND to_jsonb(a.birth_date)          IS NOT DISTINCT FROM i.depois -> 'birth_date'          THEN (i.antes ->> 'birth_date')::date          ELSE a.birth_date END,
    breed               = CASE WHEN i.antes ? 'breed'               AND to_jsonb(a.breed)               IS NOT DISTINCT FROM i.depois -> 'breed'               THEN i.antes ->> 'breed'                       ELSE a.breed END,
    category            = CASE WHEN i.antes ? 'category'            AND to_jsonb(a.category)            IS NOT DISTINCT FROM i.depois -> 'category'            THEN i.antes ->> 'category'                    ELSE a.category END,
    status              = CASE WHEN i.antes ? 'status'              AND to_jsonb(a.status)              IS NOT DISTINCT FROM i.depois -> 'status'              THEN i.antes ->> 'status'                      ELSE a.status END,
    birth_weight        = CASE WHEN i.antes ? 'birth_weight'        AND to_jsonb(a.birth_weight)        IS NOT DISTINCT FROM i.depois -> 'birth_weight'        THEN (i.antes ->> 'birth_weight')::numeric     ELSE a.birth_weight END,
    notes               = CASE WHEN i.antes ? 'notes'               AND to_jsonb(a.notes)               IS NOT DISTINCT FROM i.depois -> 'notes'               THEN i.antes ->> 'notes'                       ELSE a.notes END,
    current_property_id = CASE WHEN i.antes ? 'current_property_id' AND to_jsonb(a.current_property_id) IS NOT DISTINCT FROM i.depois -> 'current_property_id' THEN (i.antes ->> 'current_property_id')::uuid ELSE a.current_property_id END,
    sire_animal_id      = CASE WHEN i.antes ? 'sire_animal_id'      AND to_jsonb(a.sire_animal_id)      IS NOT DISTINCT FROM i.depois -> 'sire_animal_id'      THEN (i.antes ->> 'sire_animal_id')::uuid      ELSE a.sire_animal_id END,
    dam_animal_id       = CASE WHEN i.antes ? 'dam_animal_id'       AND to_jsonb(a.dam_animal_id)       IS NOT DISTINCT FROM i.depois -> 'dam_animal_id'       THEN (i.antes ->> 'dam_animal_id')::uuid       ELSE a.dam_animal_id END,
    dados_importados    = CASE WHEN i.antes ? 'dados_importados'    AND a.dados_importados              IS NOT DISTINCT FROM i.depois -> 'dados_importados'
                               THEN CASE WHEN jsonb_typeof(i.antes -> 'dados_importados') = 'null' THEN NULL ELSE i.antes -> 'dados_importados' END
                               ELSE a.dados_importados END
    FROM public.import_batch_itens i
   WHERE i.batch_id = p_b.id AND i.tabela = 'animals' AND i.acao = 'atualizado' AND a.id = i.registro_id;
  GET DIAGNOSTICS v_restaurados = ROW_COUNT;

  -- 4. Animais criados pelo lote (e o que é derivado deles)
  DELETE FROM public.animal_certifications c USING pg_temp._imp179_criados k WHERE c.animal_id = k.id;
  DELETE FROM public.animal_scores s USING pg_temp._imp179_criados k WHERE s.animal_id = k.id;
  DELETE FROM public.animals a USING pg_temp._imp179_criados k WHERE a.id = k.id;
  GET DIAGNOSTICS v_removidos = ROW_COUNT;

  RETURN jsonb_build_object(
    'animais_removidos', v_removidos, 'animais_restaurados', v_restaurados, 'campos_mantidos', v_mantidos,
    'pesagens_removidas', v_pes_removidas, 'pesagens_restauradas', v_pes_restauradas);
END;
$function$;

-- ── 11. Conferir: relê do banco; não bateu → desfaz na mesma transação ──────
CREATE OR REPLACE FUNCTION public.conferir_importacao(p_batch uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_b        public.import_batches;
  v_gravado  jsonb;
  v_dif      jsonb;
  v_desfeito jsonb;
BEGIN
  v_b := public._importacao_posse(p_batch, true);

  IF v_b.status = 'concluida' THEN
    RETURN jsonb_build_object('bateu', true, 'previa', v_b.totais_previa, 'gravado', v_b.totais_gravados,
                              'diferencas', '[]'::jsonb, 'repetido', true);
  END IF;
  IF v_b.status <> 'em_andamento' THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'importacao_encerrada', DETAIL = v_b.status;
  END IF;

  v_gravado := public._importacao_totais(p_batch);

  SELECT coalesce(jsonb_agg(jsonb_build_object('campo', k, 'previa', v_b.totais_previa -> k, 'gravado', v_gravado -> k)
                            ORDER BY k), '[]'::jsonb)
    INTO v_dif
    FROM jsonb_object_keys(v_b.totais_previa) AS k
   WHERE (v_b.totais_previa -> k) IS DISTINCT FROM (v_gravado -> k);

  IF coalesce((v_gravado ->> 'campos_divergentes')::integer, 0) > 0 THEN
    v_dif := v_dif || jsonb_build_array(jsonb_build_object(
      'campo', 'campos_divergentes', 'previa', 0, 'gravado', v_gravado -> 'campos_divergentes'));
  END IF;

  IF jsonb_array_length(v_dif) = 0 THEN
    UPDATE public.import_batches
       SET status = 'concluida', totais_gravados = v_gravado, conferencia = '[]'::jsonb,
           concluido_em = now(), atualizado_em = now()
     WHERE id = p_batch;
    RETURN jsonb_build_object('bateu', true, 'previa', v_b.totais_previa, 'gravado', v_gravado, 'diferencas', '[]'::jsonb);
  END IF;

  v_desfeito := public._importacao_desfazer(v_b);
  UPDATE public.import_batches
     SET status = 'desfeita', totais_gravados = v_gravado, conferencia = v_dif,
         erro = 'a conferência não bateu com a prévia — desfeita automaticamente',
         desfeito_em = now(), desfeito_por = auth.uid(), atualizado_em = now()
   WHERE id = p_batch;
  RETURN jsonb_build_object('bateu', false, 'previa', v_b.totais_previa, 'gravado', v_gravado,
                            'diferencas', v_dif, 'desfeito', v_desfeito);
END;
$function$;

-- ── 12. Desfazer (histórico ou falha no meio da carga) ──────────────────────
CREATE OR REPLACE FUNCTION public.desfazer_importacao(p_batch uuid, p_motivo text DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_b   public.import_batches;
  v_res jsonb;
BEGIN
  v_b := public._importacao_posse(p_batch, true);
  IF v_b.status = 'desfeita' THEN
    RETURN jsonb_build_object('ja_desfeita', true);
  END IF;

  -- Última a entrar, primeira a sair: lote mais novo que mexeu nos mesmos
  -- registros precisa ser desfeito antes.
  IF EXISTS (
    SELECT 1
      FROM public.import_batch_itens j
      JOIN public.import_batches b2 ON b2.id = j.batch_id
     WHERE b2.client_id = v_b.client_id AND b2.id <> v_b.id
       AND b2.status <> 'desfeita' AND b2.created_at > v_b.created_at
       AND j.registro_id IN (SELECT i.registro_id FROM public.import_batch_itens i WHERE i.batch_id = v_b.id)
  ) THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'importacao_posterior';
  END IF;

  v_res := public._importacao_desfazer(v_b);
  UPDATE public.import_batches
     SET status = 'desfeita', desfeito_em = now(), desfeito_por = auth.uid(), atualizado_em = now(),
         erro = coalesce(left(p_motivo, 500), erro)
   WHERE id = p_batch;
  RETURN v_res;
END;
$function$;

-- ── 13. Score dos animais do lote, em blocos (depois da conferência) ────────
CREATE OR REPLACE FUNCTION public._importacao_alvo_score(p_batch uuid)
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT DISTINCT i.registro_id
    FROM public.import_batch_itens i
   WHERE i.batch_id = p_batch AND i.tabela = 'animals'
     AND (i.acao <> 'igual'
          OR EXISTS (SELECT 1 FROM public.import_batch_itens w
                      WHERE w.batch_id = p_batch AND w.tabela = 'weights' AND w.acao <> 'igual'
                        AND (w.depois ->> 'animal_id')::uuid = i.registro_id));
$function$;

CREATE OR REPLACE FUNCTION public.recalcular_scores_importacao(p_batch uuid, p_limite integer DEFAULT 100)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_b      public.import_batches;
  v_total  integer;
  v_feitos integer := 0;
  v_id     uuid;
  v_prop   uuid;
  v_lim    integer := least(greatest(coalesce(p_limite, 100), 1), 300);
BEGIN
  v_b := public._importacao_posse(p_batch, true);
  IF v_b.status <> 'concluida' OR v_b.score_status <> 'aguardando' THEN
    RETURN jsonb_build_object('processados', 0, 'total', 0, 'fim', true, 'score_status', v_b.score_status);
  END IF;

  SELECT count(*) INTO v_total FROM public._importacao_alvo_score(p_batch);

  -- Sem cascata por animal (passaporte/fazenda/produtor): roda uma vez no fim.
  PERFORM set_config('app.agraas_score_sem_cascata', 'on', true);
  BEGIN
    FOR v_id IN
      SELECT x FROM public._importacao_alvo_score(p_batch) AS x ORDER BY x
      OFFSET v_b.scores_calculados LIMIT v_lim
    LOOP
      PERFORM public.calculate_agraas_score_v3(v_id, 'importacao', p_batch, 'IMPORT');
      PERFORM public.refresh_animal_passport(v_id);
      v_feitos := v_feitos + 1;
    END LOOP;
  EXCEPTION WHEN insufficient_privilege THEN
    -- Sem a 171 o score ainda usa parâmetro privilegiado: 42501 pela API.
    UPDATE public.import_batches SET score_status = 'pendente', atualizado_em = now() WHERE id = p_batch;
    RETURN jsonb_build_object('processados', 0, 'total', v_total, 'fim', true, 'score_status', 'pendente');
  END;

  IF v_b.scores_calculados + v_feitos >= v_total THEN
    FOR v_prop IN
      SELECT DISTINCT a.current_property_id FROM public.animals a
       WHERE a.id IN (SELECT x FROM public._importacao_alvo_score(p_batch) AS x)
         AND a.current_property_id IS NOT NULL
    LOOP
      PERFORM public.calculate_farm_score(v_prop);
    END LOOP;
    PERFORM public.calculate_producer_score(v_b.client_id);
    UPDATE public.import_batches
       SET score_status = 'ok', scores_calculados = scores_calculados + v_feitos, atualizado_em = now()
     WHERE id = p_batch;
    RETURN jsonb_build_object('processados', v_feitos, 'total', v_total, 'fim', true, 'score_status', 'ok');
  END IF;

  UPDATE public.import_batches
     SET scores_calculados = scores_calculados + v_feitos, atualizado_em = now()
   WHERE id = p_batch;
  RETURN jsonb_build_object('processados', v_feitos, 'total', v_total, 'fim', false, 'score_status', 'aguardando');
END;
$function$;

-- ── 14. Permissões ──────────────────────────────────────────────────────────
-- Internas: só as funções SECURITY DEFINER acima (dono postgres) chamam.
REVOKE ALL ON FUNCTION public._importacao_posse(uuid, boolean)            FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._importacao_totais(uuid)                    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._importacao_desfazer(public.import_batches) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._importacao_alvo_score(uuid)                FROM PUBLIC, anon, authenticated;

-- Públicas: só usuário logado (e service_role para manutenção).
REVOKE ALL ON FUNCTION public.iniciar_importacao(text, jsonb, text, text, uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.importar_animais_lote(uuid, jsonb, integer)            FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.conferir_importacao(uuid)                               FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.desfazer_importacao(uuid, text)                         FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.recalcular_scores_importacao(uuid, integer)             FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.iniciar_importacao(text, jsonb, text, text, uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.importar_animais_lote(uuid, jsonb, integer)            TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.conferir_importacao(uuid)                               TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.desfazer_importacao(uuid, text)                         TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.recalcular_scores_importacao(uuid, integer)             TO authenticated, service_role;

COMMIT;
