-- ============================================================================
-- 185 · Conta DEMO: classificar as contas antigas por categoria gerencial
-- ============================================================================
-- Só a conta demo (client 79c94a7e-b233-4e85-9d72-6d08477c21c9, lucas@agraas).
-- As contas do seed (173) e das notas demo foram criadas antes da categoria
-- obrigatória (183) e apareciam como "Sem categoria" (≈ R$ 514 mil em aberto)
-- na visão Por categoria — o oposto do "nunca Outros" que a demo defende.
--
-- O que faz (dado da demo, nenhum outro cliente é tocado):
--   1. cria a categoria "Arrendamento de terra e pasto" (grupo Estrutura,
--      despesa), que faltava na taxonomia sugerida;
--   2. classifica cada conta pela descrição, em ordem de prioridade, só onde a
--      categoria está vazia — despesa só em conta a pagar, receita só em conta
--      a receber (mesma regra de criar_titulo_avulso, 183);
--   3. não muda valor, vencimento, status, natureza nem fornecedor.
-- Reaplicar não faz nada (só mexe em categoria vazia).
-- Ordem do Lucas (01/12/2026): ajustes da demo que couberem, sem risco.
-- Rollback: supabase/rollbacks/185_down.sql
-- ============================================================================

BEGIN;

DO $demo185$
DECLARE
  v_demo constant uuid := '79c94a7e-b233-4e85-9d72-6d08477c21c9';
  r record;
  v_n integer;
  v_total integer := 0;
  v_sobra integer;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.clients WHERE id = v_demo) THEN
    RAISE NOTICE '185: conta demo ausente — nada a fazer';
    RETURN;
  END IF;

  INSERT INTO public.categorias_gerenciais (client_id, grupo, nome, tipo, ativo, ordem)
  SELECT v_demo, 'Estrutura', 'Arrendamento de terra e pasto', 'despesa', true, 50
   WHERE NOT EXISTS (SELECT 1 FROM public.categorias_gerenciais
                      WHERE client_id = v_demo AND nome = 'Arrendamento de terra e pasto');

  FOR r IN
    SELECT * FROM (VALUES
      (1,  'pagar',   '%diesel%',             'Diesel'),
      (2,  'pagar',   '%ureia%',              'Adubos e fertilizantes'),
      (3,  'pagar',   '%adubo%',              'Adubos e fertilizantes'),
      (4,  'pagar',   '%defensivo%',          'Defensivos'),
      (5,  'pagar',   '%fungicida%',          'Defensivos'),
      (6,  'pagar',   '%arrendamento%',       'Arrendamento de terra e pasto'),
      (7,  'pagar',   '%energia%',            'Energia elétrica'),
      (8,  'pagar',   '%folha de pagamento%', 'Salários e encargos'),
      (9,  'pagar',   '%sal mineral%',        'Sal mineral e suplementos'),
      (10, 'pagar',   '%NF-e 12345%',         'Sal mineral e suplementos'),
      (11, 'pagar',   '%nutrição animal%',    'Rações e concentrados'),
      (20, 'pagar',   '%IATF%',               'Reprodução (sêmen, IATF)'),
      (21, 'pagar',   '%semente%',            'Sementes e mudas'),
      (22, 'pagar',   '%revisão%',            'Serviços de manutenção'),
      (23, 'receber', '%vaca%',               'Venda de gado'),
      (12, 'receber', '%soja%',               'Venda de grãos'),
      (13, 'receber', '%boi%',                'Venda de gado'),
      (14, 'receber', '%bezerr%',             'Venda de gado'),
      (15, 'receber', '%frigor%',             'Venda de gado'),
      (16, 'receber', '%JBS%',                'Venda de gado'),
      (17, 'receber', '%Marfrig%',            'Venda de gado'),
      (18, 'receber', '%Minerva%',            'Venda de gado'),
      (19, 'receber', '%Mataboi%',            'Venda de gado')
    ) AS m(prioridade, tipo, padrao, categoria)
    ORDER BY prioridade
  LOOP
    UPDATE public.titulos_financeiros t
       SET categoria_id = c.id
      FROM public.categorias_gerenciais c
     WHERE t.client_id = v_demo
       AND t.categoria_id IS NULL
       AND t.tipo = r.tipo
       AND t.descricao ILIKE r.padrao
       AND c.client_id = v_demo
       AND c.nome = r.categoria
       AND ((r.tipo = 'pagar' AND c.tipo <> 'receita') OR (r.tipo = 'receber' AND c.tipo IN ('receita','financeiro')));
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_total := v_total + v_n;
  END LOOP;

  SELECT count(*) INTO v_sobra
    FROM public.titulos_financeiros
   WHERE client_id = v_demo AND categoria_id IS NULL AND status <> 'cancelado';

  RAISE NOTICE '185: % contas classificadas; % ainda sem categoria.', v_total, v_sobra;
END
$demo185$;

COMMIT;
