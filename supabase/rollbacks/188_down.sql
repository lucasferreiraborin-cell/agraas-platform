-- ============================================================================
-- 188_down · Sem volta automática (de propósito)
-- ============================================================================
-- A 188 trocou, só na conta demo, nomes e CNPJs de empresas reais por fictícios
-- e apagou 2 notas sem relação com a fazenda. Voltar exigiria gravar de novo
-- esses nomes, CNPJs e o XML de um terceiro neste repositório, que é público.
-- Para restaurar o estado anterior, use a cópia da fazenda demo de 04/12/2026
-- (Desktop\Agraas\copia-fazenda-demo-2026-12-04.json, fora do repositório):
-- tabelas fiscal_invoices, fiscal_invoice_items, fiscal_alerts,
-- titulos_financeiros e sales, filtradas pelo client_id da demo.
-- ============================================================================

DO $down188$
BEGIN
  RAISE NOTICE '188_down: sem volta automática; restaure da cópia de 04/12/2026.';
END
$down188$;
