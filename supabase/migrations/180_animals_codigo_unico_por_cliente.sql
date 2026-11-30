-- ============================================================================
-- 180 · Código de animal único por cliente
-- ============================================================================
-- ATENÇÃO: APLICAR SÓ DEPOIS DA LIMPEZA D-11 (cópias da 1ª carga da FSJBE).
--
-- Em 25/11/2026 (SELECT): a FSJBE tem 3.019 animais para 1.810 códigos —
-- 1.209 cópias. Com elas no banco, este índice não sobe. Os outros clientes
-- (58 animais) não têm repetição nem pela chave normalizada.
--
-- O índice é a trava definitiva contra o bug de 17/11: mesmo que algum
-- caminho grave animal sem passar pela importação em lote (179), dois
-- cadastros com o mesmo código no mesmo cliente passam a ser impossíveis.
-- Usa a mesma chave da importação (chave_codigo_animal: maiúsculas, sem
-- espaço, sem zero à esquerda) — "0123" e "123" contam como o mesmo brinco.
--
-- Efeito colateral esperado: cadastro manual (/animais/novo) com código já
-- existente passa a falhar com 23505 em vez de duplicar.
--
-- Depende da 179 (função chave_codigo_animal). Aborta com mensagem clara se
-- ainda houver repetição — nada é alterado nesse caso.
-- NÃO APLICAR sem ordem expressa do Lucas (D-10).
-- Rollback: supabase/rollbacks/180_down.sql
-- ============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';

DO $$
DECLARE
  v_codigos  integer;
  v_clientes integer;
BEGIN
  IF to_regprocedure('public.chave_codigo_animal(text)') IS NULL THEN
    RAISE EXCEPTION '180 depende da 179 (função public.chave_codigo_animal). Aplique a 179 antes.';
  END IF;

  SELECT count(*), count(DISTINCT client_id) INTO v_codigos, v_clientes
    FROM (SELECT client_id, public.chave_codigo_animal(internal_code)
            FROM public.animals
           WHERE public.chave_codigo_animal(internal_code) IS NOT NULL
           GROUP BY 1, 2
          HAVING count(*) > 1) d;

  IF v_codigos > 0 THEN
    RAISE EXCEPTION '180 abortada: % código(s) repetido(s) em % cliente(s). Faça a limpeza D-11 antes de aplicar.',
      v_codigos, v_clientes;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS animals_cliente_codigo_uniq
  ON public.animals (client_id, public.chave_codigo_animal(internal_code))
  WHERE public.chave_codigo_animal(internal_code) IS NOT NULL;

COMMIT;
