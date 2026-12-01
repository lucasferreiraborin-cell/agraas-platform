-- ============================================================================
-- 184 · Limpeza das cópias da 1ª carga da FSJBE (D-11, opção A)
-- ============================================================================
-- Ordem do Lucas, 30/11/2026: "Apaga as cópias" (apagar só as cópias, com
-- backup; o 1º registro de cada código fica).
--
-- Diagnóstico (SELECT em transação desfeita, 01/12/2026):
--   · FSJBE (client 00000000-0000-0000-0003-000000000001): 3.019 animais para
--     1.810 códigos (chave_codigo_animal, da 179) — 1.209 cópias;
--   · todas as cópias são de 17/11/2026 (carga por /migrar-dados, já fora de uso)
--     e IDÊNTICAS ao registro mais antigo do mesmo código em todos os campos de
--     cadastro (sexo, nascimento, raça, categoria, situação, propriedade, pai,
--     mãe, apelido, RFID, peso ao nascer, observações, registro, conta);
--   · nenhuma cópia é referenciada por nenhuma das FKs que apontam para animals
--     (pesagem, aplicação, movimento, score, venda, nota, lote, genealogia…).
--
-- O que faz:
--   1. refaz o diagnóstico e ABORTA se algo mudou: cópias ≠ 1.209, alguma cópia
--      diferente do registro mantido, ou alguma referência a uma cópia;
--   2. guarda as linhas apagadas em public._backup_d11_animais (linha inteira +
--      id do registro mantido + data) — RLS ligada, leitura só para admin;
--   3. apaga as 1.209 cópias e confere: 1.810 animais, 0 códigos repetidos.
-- Reaplicar depois de concluída não faz nada (detecta o backup completo).
--
-- Não cria o índice único (180): ele tem ordem própria.
-- Rollback: supabase/rollbacks/184_down.sql (devolve as linhas do backup).
-- ============================================================================

BEGIN;

SET LOCAL lock_timeout = '10s';

DO $d11$
DECLARE
  v_cli        constant uuid    := '00000000-0000-0000-0003-000000000001';
  v_esperadas  constant integer := 1209;
  v_copias     integer;
  v_diferentes integer;
  v_backup     integer;
  v_total      integer;
  v_repetidos  integer;
  r            record;
  v            bigint;
  v_refs       jsonb := '{}'::jsonb;
BEGIN
  IF to_regprocedure('public.chave_codigo_animal(text)') IS NULL THEN
    RAISE EXCEPTION '184 depende da 179 (função public.chave_codigo_animal).';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.clients WHERE id = v_cli) THEN
    RAISE EXCEPTION '184: cliente FSJBE não encontrado.';
  END IF;

  DROP TABLE IF EXISTS pg_temp._copias_d11;
  CREATE TEMP TABLE _copias_d11 ON COMMIT DROP AS
  WITH base AS (
    SELECT a.id, a.created_at,
           row_number()  OVER w AS rn,
           first_value(a.id) OVER w AS id_mantido
      FROM public.animals a
     WHERE a.client_id = v_cli
       AND public.chave_codigo_animal(a.internal_code) IS NOT NULL
    WINDOW w AS (PARTITION BY public.chave_codigo_animal(a.internal_code) ORDER BY a.created_at, a.id)
  )
  SELECT b.id, b.id_mantido
    FROM base b
   WHERE b.rn > 1;

  SELECT count(*) INTO v_copias FROM _copias_d11;

  -- Reaplicação: nada a fazer se o backup completo já existe e não há cópias.
  IF v_copias = 0 AND to_regclass('public._backup_d11_animais') IS NOT NULL THEN
    EXECUTE 'SELECT count(*) FROM public._backup_d11_animais' INTO v_backup;
    IF v_backup = v_esperadas THEN
      RAISE NOTICE '184 já aplicada: % linhas no backup, nenhuma cópia restante.', v_backup;
      RETURN;
    END IF;
  END IF;

  IF v_copias <> v_esperadas THEN
    RAISE EXCEPTION '184 abortada: % cópias encontradas, esperadas %. Refazer o diagnóstico.', v_copias, v_esperadas;
  END IF;

  SELECT count(*) INTO v_diferentes
    FROM _copias_d11 c
    JOIN public.animals b ON b.id = c.id
    JOIN public.animals k ON k.id = c.id_mantido
   WHERE (b.sex, b.birth_date, b.breed, b.category, b.status, b.current_property_id, b.blood_type,
          b.sire_animal_id, b.dam_animal_id, b.nickname, b.rfid, b.birth_weight, b.notes,
          b.numero_registro, b.internal_code, b.conta_contabil, b.dados_importados, b.client_id)
         IS DISTINCT FROM
         (k.sex, k.birth_date, k.breed, k.category, k.status, k.current_property_id, k.blood_type,
          k.sire_animal_id, k.dam_animal_id, k.nickname, k.rfid, k.birth_weight, k.notes,
          k.numero_registro, k.internal_code, k.conta_contabil, k.dados_importados, k.client_id);
  IF v_diferentes > 0 THEN
    RAISE EXCEPTION '184 abortada: % cópia(s) diferem do registro mantido.', v_diferentes;
  END IF;

  FOR r IN
    SELECT c.conrelid::regclass::text AS tabela, att.attname AS coluna
      FROM pg_constraint c
      JOIN pg_attribute att ON att.attrelid = c.conrelid AND att.attnum = c.conkey[1]
     WHERE c.contype = 'f' AND c.confrelid = 'public.animals'::regclass
  LOOP
    EXECUTE format('SELECT count(*) FROM %s t WHERE t.%I IN (SELECT id FROM _copias_d11)', r.tabela, r.coluna) INTO v;
    IF v > 0 THEN
      v_refs := v_refs || jsonb_build_object(r.tabela || '.' || r.coluna, v);
    END IF;
  END LOOP;
  IF v_refs <> '{}'::jsonb THEN
    RAISE EXCEPTION '184 abortada: há referências às cópias: %', v_refs;
  END IF;

  -- Backup integral das linhas que saem.
  IF to_regclass('public._backup_d11_animais') IS NULL THEN
    CREATE TABLE public._backup_d11_animais AS
      SELECT a.*, c.id_mantido AS d11_id_mantido, now() AS d11_apagado_em
        FROM public.animals a
        JOIN _copias_d11 c ON c.id = a.id;
  ELSE
    RAISE EXCEPTION '184 abortada: public._backup_d11_animais já existe com conteúdo inesperado.';
  END IF;

  ALTER TABLE public._backup_d11_animais ADD PRIMARY KEY (id);
  ALTER TABLE public._backup_d11_animais ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON public._backup_d11_animais FROM PUBLIC, anon, authenticated;
  GRANT SELECT ON public._backup_d11_animais TO authenticated;
  CREATE POLICY backup_d11_admin_le ON public._backup_d11_animais
    FOR SELECT USING (public.is_admin());
  COMMENT ON TABLE public._backup_d11_animais IS
    'D-11 (01/12/2026): cópias idênticas da 1ª carga da FSJBE (17/11) apagadas pela migration 184. '
    'Linha inteira + registro mantido. Reversão: supabase/rollbacks/184_down.sql.';

  EXECUTE 'SELECT count(*) FROM public._backup_d11_animais' INTO v_backup;
  IF v_backup <> v_esperadas THEN
    RAISE EXCEPTION '184 abortada: backup com % linhas, esperadas %.', v_backup, v_esperadas;
  END IF;

  DELETE FROM public.animals a USING _copias_d11 c WHERE a.id = c.id;

  SELECT count(*) INTO v_total FROM public.animals WHERE client_id = v_cli;
  SELECT count(*) INTO v_repetidos
    FROM (SELECT public.chave_codigo_animal(internal_code)
            FROM public.animals
           WHERE client_id = v_cli AND public.chave_codigo_animal(internal_code) IS NOT NULL
           GROUP BY 1 HAVING count(*) > 1) d;
  IF v_repetidos > 0 THEN
    RAISE EXCEPTION '184 abortada: ainda há % código(s) repetido(s).', v_repetidos;
  END IF;

  RAISE NOTICE '184: % cópias apagadas (backup em public._backup_d11_animais); FSJBE com % animais.', v_copias, v_total;
END
$d11$;

COMMIT;
