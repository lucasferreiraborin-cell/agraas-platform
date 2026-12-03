-- Rollback da 186 (saldo informado nas contas bancárias). APAGA DADO: o saldo
-- e a data informados em cada conta (colunas saldo_inicial e saldo_em). As
-- contas, as baixas e o vínculo título → conta (bank_account_id) continuam.
-- O REVOKE de anon não é desfeito: endurecimento sem efeito para o portal.
-- Só com ordem expressa do Lucas. Idempotente.
BEGIN;

DROP INDEX IF EXISTS public.titulos_bank_account_idx;

DO $$
BEGIN
  IF to_regclass('public.bank_accounts') IS NOT NULL THEN
    ALTER TABLE public.bank_accounts DROP CONSTRAINT IF EXISTS bank_accounts_saldo_coerente;
    ALTER TABLE public.bank_accounts
      DROP COLUMN IF EXISTS saldo_em,
      DROP COLUMN IF EXISTS saldo_inicial;
  END IF;
END $$;

COMMIT;
