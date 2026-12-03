-- ============================================================================
-- 186 · Saldo informado nas contas bancárias (Financeiro 2.0)
-- ============================================================================
-- Agraas Gestão, 02/12/2026. A projeção de caixa partia de zero: o sistema não
-- sabia quanto o produtor tem no banco. Aqui a conta bancária (bank_accounts,
-- 144) ganha um SALDO INFORMADO NUMA DATA. O saldo de hoje é calculado no app:
--
--   saldo atual = saldo_inicial
--               + recebimentos baixados NA CONTA com data_baixa > saldo_em
--               − pagamentos  baixados NA CONTA com data_baixa > saldo_em
--
-- (saldo_em = saldo no FIM daquele dia: baixa do próprio dia já está nele.)
-- Fonte das baixas: titulos_financeiros.bank_account_id (existe desde a 172;
-- o trigger da 183 já recusa conta de outro cliente, e o estorno da 183 zera a
-- conta). Lógica e testes: lib/gestao/caixa-projecao.ts.
--
-- ADITIVA. Colunas novas, nullable, em bank_accounts:
--   saldo_inicial  numeric(14,2)  pode ser negativo (cheque especial)
--   saldo_em       date           dia a que o saldo se refere
-- CHECK: os dois juntos ou nenhum (saldo sem data não serve para calcular).
-- Índice em titulos_financeiros(bank_account_id, data_baixa): soma das baixas
-- por conta e FK que ainda não tinha índice (ON DELETE SET NULL varria a
-- tabela).
--
-- Endurecimento (mesmo critério da 183 para titulos_financeiros): a sessão
-- anônima perde os privilégios em bank_accounts. A RLS já barrava as linhas
-- (policies só TO authenticated), mas TRUNCATE não passa por RLS, e a tabela
-- passa a guardar saldo. Nenhuma rota pública lê contas bancárias;
-- generate_lcdpr_txt roda como dono da função.
--
-- Degradação: o app funciona SEM esta migration (coluna ausente → 42703/
-- PGRST204): saldo em caixa aparece como "informe o saldo" e a projeção parte
-- de zero com o aviso "sem saldo inicial".
--
-- Idempotente (IF NOT EXISTS / DROP ... IF EXISTS). Não apaga nem altera dado.
-- NÃO APLICAR sem ordem expressa do Lucas (regra de casa D-10).
-- Depende da 144 (bank_accounts) e da 172 (titulos_financeiros).
-- Rollback: supabase/rollbacks/186_down.sql
-- ============================================================================

BEGIN;

ALTER TABLE public.bank_accounts
  ADD COLUMN IF NOT EXISTS saldo_inicial numeric(14,2),
  ADD COLUMN IF NOT EXISTS saldo_em date;

ALTER TABLE public.bank_accounts DROP CONSTRAINT IF EXISTS bank_accounts_saldo_coerente;
ALTER TABLE public.bank_accounts ADD CONSTRAINT bank_accounts_saldo_coerente
  CHECK ((saldo_inicial IS NULL) = (saldo_em IS NULL));

CREATE INDEX IF NOT EXISTS titulos_bank_account_idx
  ON public.titulos_financeiros (bank_account_id, data_baixa)
  WHERE bank_account_id IS NOT NULL;

REVOKE ALL ON public.bank_accounts FROM anon;

COMMENT ON COLUMN public.bank_accounts.saldo_inicial IS
  '186 (02/12/2026): saldo informado pelo produtor no fim do dia saldo_em. Saldo atual = este + baixas da conta depois de saldo_em (calculado no app).';
COMMENT ON COLUMN public.bank_accounts.saldo_em IS
  '186: dia a que saldo_inicial se refere. Baixas com data_baixa > saldo_em entram no saldo atual.';
COMMENT ON CONSTRAINT bank_accounts_saldo_coerente ON public.bank_accounts IS
  '186: saldo e data andam juntos (os dois preenchidos ou nenhum).';

COMMIT;
