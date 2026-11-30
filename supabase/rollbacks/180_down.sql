-- Rollback da 180 — remove o índice único (client_id, chave do código).
-- Sem ele, a proteção contra código repetido volta a depender só da trava
-- da importação em lote (179).
BEGIN;
DROP INDEX IF EXISTS public.animals_cliente_codigo_uniq;
COMMIT;
