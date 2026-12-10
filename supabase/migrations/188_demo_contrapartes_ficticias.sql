-- ============================================================================
-- 188 · Conta demo: contrapartes fictícias e notas antigas sem relação fora
-- ============================================================================
-- A fazenda demo (client 79c94a7e-…, "Fazenda Boa Vista (demonstração)") herdou
-- da época do Rastreio 14 notas com origem 'legacy_migration' que aparecem no
-- Gestão (Notas fiscais, detalhe da nota, contas a receber, maiores clientes):
--   • 11 vendas de gado (mai–ago/2026) com frigoríficos de verdade como comprador,
--     numeração interna ("VENDA-BACKFILL-…"), chave de acesso falsa e item
--     "Bovino vivo (backfill venda <uuid>)"; as vendas ligadas (tabela sales, do
--     Rastreio) guardam também o CNPJ verdadeiro desses compradores;
--   • 1 compra de ração com emitente genérico e número interno;
--   • 2 notas sem relação com a fazenda (sem conta, sem estoque, sem venda), uma
--     delas com o XML de um terceiro.
-- O parceiro (iBoi) explora a demo sozinho: nome e CNPJ de empresa real em dado
-- fictício não podem aparecer. O que faz, SÓ na conta demo e por id:
--   1. as 11 vendas ganham comprador fictício ("Frigorífico … Demo Ltda"),
--      número comum (1201–1211, pela ordem de emissão), série 1, chave de acesso
--      fictícia de 44 dígitos (CNPJ 99.999.999, como as demais notas demo),
--      origem 'manual' e item "Bovino vivo para abate"; as contas a receber e as
--      vendas ligadas acompanham (nome, CNPJ fictício e destino em GO);
--   2. a compra de ração vira "Nutrição Animal Demo Ltda", número 48213;
--   3. as 2 notas sem relação saem (itens e alertas vão junto por cascata).
-- Valores, datas, centros, categorias e baixas NÃO mudam: os números das telas
-- ficam iguais. Nomes e CNPJs reais não entram neste repositório (público):
-- tudo é feito por id. Reaplicar não faz nada.
-- Sem volta automática (ver supabase/rollbacks/188_down.sql): a cópia da demo de
-- 04/12/2026 (fora do repositório) restaura o estado anterior.
-- ============================================================================

BEGIN;

DO $demo188$
DECLARE
  v_demo constant uuid := '79c94a7e-b233-4e85-9d72-6d08477c21c9';
  v_lixo constant uuid[] := ARRAY['d7fadf61-ddc6-4541-b54e-8815d0583458', '6629bb02-3372-447b-8f95-4d5d94824b60']::uuid[];
  v_alvos integer;
  v_fora  integer;
  r record;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.clients WHERE id = v_demo AND email = 'demo@agraas.com.br') THEN
    RAISE EXCEPTION '188 abortada: fazenda demo não encontrada.';
  END IF;

  -- IF NOT EXISTS + TRUNCATE: rodar duas vezes na mesma transação (ensaio) não quebra.
  CREATE TEMP TABLE IF NOT EXISTS _demo188 (
    nota uuid PRIMARY KEY, numero text, nome text, documento text, destino text, chave text, venda boolean
  ) ON COMMIT DROP;
  TRUNCATE _demo188;
  INSERT INTO _demo188 VALUES
    ('14773868-7114-4d38-aa66-2c92a628148e', '1201',  'Frigorífico Serra Demo Ltda',    '99.999.999/0007-87', 'Goiânia/GO',   '52260599999999000191550010000012011397138605', true),
    ('fa638339-f31e-433a-bf5c-41c75d6466cf', '1202',  'Frigorífico Serra Demo Ltda',    '99.999.999/0007-87', 'Goiânia/GO',   '52260599999999000191550010000012021456449486', true),
    ('d55c9f1b-601a-4a16-bf0d-4c1cafb2c8c3', '1203',  'Frigorífico Cerrado Demo Ltda',  '99.999.999/0004-34', 'Jataí/GO',     '52260599999999000191550010000012031105044723', true),
    ('49a66560-d3e5-4b4f-8baa-f9746cf5f88b', '1204',  'Frigorífico Cerrado Demo Ltda',  '99.999.999/0004-34', 'Jataí/GO',     '52260599999999000191550010000012041424032967', true),
    ('478f8591-37a2-447b-8ca9-49fb4da99a85', '1205',  'Frigorífico Planalto Demo Ltda', '99.999.999/0005-15', 'Mineiros/GO',  '52260799999999000191550010000012051194380530', true),
    ('ffb7458d-a32d-495c-8c39-6d87515398f2', '1206',  'Frigorífico Planalto Demo Ltda', '99.999.999/0005-15', 'Mineiros/GO',  '52260799999999000191550010000012061460880419', true),
    ('94398845-d364-4cff-9041-3e35494986db', '1207',  'Frigorífico Vale Demo Ltda',     '99.999.999/0006-04', 'Rio Verde/GO', '52260799999999000191550010000012071625907145', true),
    ('2bf37f1b-88c6-4598-9768-8b862ef4486b', '1208',  'Frigorífico Vale Demo Ltda',     '99.999.999/0006-04', 'Rio Verde/GO', '52260799999999000191550010000012081453973355', true),
    ('415fe66a-0736-47a9-a745-c4b98e0025db', '1209',  'Frigorífico Serra Demo Ltda',    '99.999.999/0007-87', 'Goiânia/GO',   '52260799999999000191550010000012091571422631', true),
    ('f0a66dd1-04df-45db-b2ad-a4fae9479787', '1210',  'Frigorífico Planalto Demo Ltda', '99.999.999/0005-15', 'Mineiros/GO',  '52260899999999000191550010000012101501788593', true),
    ('6aaaad9f-1037-4b29-911e-5840f2fc5221', '1211',  'Frigorífico Cerrado Demo Ltda',  '99.999.999/0004-34', 'Jataí/GO',     '52260899999999000191550010000012111456713043', true),
    ('d3c8de17-0aec-4b5d-bf67-4d42cb0bf027', '48213', 'Nutrição Animal Demo Ltda',      '99.999.999/0008-68', NULL,           '52260899999999000868550010000482131254048499', false);

  -- Todas as notas-alvo que ainda existem têm de ser da conta demo.
  SELECT count(*) INTO v_fora
    FROM public.fiscal_invoices f
   WHERE (f.id IN (SELECT nota FROM _demo188) OR f.id = ANY (v_lixo)) AND f.client_id <> v_demo;
  IF v_fora > 0 THEN
    RAISE EXCEPTION '188 abortada: % nota(s)-alvo não são da conta demo.', v_fora;
  END IF;

  -- Já aplicada? (nenhuma nota-alvo com origem antiga e nenhuma nota-lixo)
  SELECT count(*) INTO v_alvos
    FROM public.fiscal_invoices f
   WHERE f.client_id = v_demo
     AND ((f.id IN (SELECT nota FROM _demo188) AND f.source = 'legacy_migration') OR f.id = ANY (v_lixo));
  IF v_alvos = 0 THEN
    DROP TABLE _demo188;
    RAISE NOTICE '188 já aplicada.';
    RETURN;
  END IF;

  -- 1 e 2. Notas: número, série, chave, origem e contraparte (no mesmo campo de antes).
  UPDATE public.fiscal_invoices f
     SET number = d.numero,
         series = coalesce(f.series, '1'),
         access_key = d.chave,
         source = 'manual',
         recipient_name = CASE WHEN f.recipient_name IS NOT NULL THEN d.nome ELSE f.recipient_name END,
         issuer_name    = CASE WHEN coalesce(f.issuer_name, '') <> '' THEN d.nome ELSE f.issuer_name END,
         issuer_cnpj    = CASE WHEN d.venda THEN f.issuer_cnpj ELSE regexp_replace(d.documento, '\D', '', 'g') END
    FROM _demo188 d
   WHERE f.id = d.nota AND f.client_id = v_demo;

  UPDATE public.fiscal_invoice_items i
     SET description = 'Bovino vivo para abate'
    FROM _demo188 d
   WHERE i.fiscal_invoice_id = d.nota AND d.venda AND i.description LIKE 'Bovino vivo (backfill%';

  -- Contas a receber/pagar ligadas: descrição e contraparte (a parcela fica).
  UPDATE public.titulos_financeiros t
     SET descricao = 'NF-e ' || d.numero || ' · ' || d.nome || coalesce(substring(t.descricao from ' · parcela [0-9]+$'), ''),
         contraparte_nome = d.nome
    FROM _demo188 d
   WHERE t.fiscal_invoice_id = d.nota AND t.client_id = v_demo;

  -- Vendas do Rastreio ligadas às notas: comprador, CNPJ e destino fictícios.
  UPDATE public.sales s
     SET buyer_name = d.nome, buyer_document = d.documento, destination_property = d.destino
    FROM _demo188 d
   WHERE s.fiscal_invoice_id = d.nota AND d.venda AND s.client_id = v_demo;

  -- 3. Notas sem relação com a fazenda.
  DELETE FROM public.fiscal_invoices WHERE id = ANY (v_lixo) AND client_id = v_demo;

  DROP TABLE _demo188;
  FOR r IN SELECT count(*) AS n FROM public.fiscal_invoices WHERE client_id = v_demo AND source = 'legacy_migration' LOOP
    RAISE NOTICE '188: contrapartes fictícias na conta demo; notas com origem antiga restantes: %.', r.n;
  END LOOP;
END
$demo188$;

COMMIT;
