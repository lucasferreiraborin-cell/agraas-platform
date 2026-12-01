-- Rollback da 183 (financeiro gerencial). APAGA DADOS: as PREVISÕES (status
-- 'previsto' — nunca foram dívida real; o trigger da 181 registra a exclusão na
-- auditoria) e as colunas categoria_id, fornecedor_id, recorrencia_id e
-- criado_por de titulos_financeiros. Contas reais (aberto, pago, cancelado)
-- continuam, sem essas colunas. Fornecedores cadastrados pelos lançamentos
-- continuam em suppliers.
-- Rode ANTES do 181_down: categoria_id aponta para categorias_gerenciais.
-- Os REVOKE de anon (titulos_financeiros, produto_apelidos) não são desfeitos:
-- endurecimento sem efeito para quem usa o portal.
-- Idempotente.
BEGIN;

DO $$
BEGIN
  IF to_regclass('public.titulos_financeiros') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_titulos_regras ON public.titulos_financeiros;
    DELETE FROM public.titulos_financeiros WHERE status = 'previsto';

    ALTER TABLE public.titulos_financeiros DROP CONSTRAINT IF EXISTS titulo_previsto_coerente;
    ALTER TABLE public.titulos_financeiros DROP CONSTRAINT IF EXISTS titulos_financeiros_status_check;
    ALTER TABLE public.titulos_financeiros ADD CONSTRAINT titulos_financeiros_status_check
      CHECK (status IN ('aberto','pago','cancelado'));

    DROP INDEX IF EXISTS public.titulos_recorrencia_idx;
    DROP INDEX IF EXISTS public.titulos_fornecedor_idx;
    DROP INDEX IF EXISTS public.titulos_categoria_idx;

    ALTER TABLE public.titulos_financeiros
      DROP COLUMN IF EXISTS criado_por,
      DROP COLUMN IF EXISTS recorrencia_id,
      DROP COLUMN IF EXISTS fornecedor_id,
      DROP COLUMN IF EXISTS categoria_id;
  END IF;
END $$;

DROP FUNCTION IF EXISTS public.estornar_baixa_titulo(uuid, uuid, text);
DROP FUNCTION IF EXISTS public.oficializar_titulo_previsto(uuid, uuid, numeric, date, uuid);
DROP FUNCTION IF EXISTS public.criar_titulo_avulso(uuid, text, text, numeric, date, uuid, uuid, text, text, uuid, text, integer, integer, boolean, text, boolean);
DROP FUNCTION IF EXISTS public._financeiro_fornecedor(uuid, text, text);
DROP FUNCTION IF EXISTS public.natureza_da_categoria(text, text, text);
DROP FUNCTION IF EXISTS public.tg_titulos_financeiros_regras();

COMMIT;
