-- =============================================================================
-- 171_score.sql · Score sem session_replication_role (D-12)
-- =============================================================================
-- Prova pelo PAPEL da API (authenticated + JWT), não pelo console: o supautils
-- libera session_replication_role pelo papel corrente — reproduzido em 25/11
-- com session_user = postgres:
--     SET LOCAL ROLE authenticated;
--     SET LOCAL session_replication_role = replica;  → 42501
-- Logo, este arquivo FALHA no T2 com a definição anterior à 171 (42501) e
-- passa com a 171. Tudo em BEGIN … ROLLBACK: o usuário de teste, o cliente
-- (criado pelo trigger handle_new_auth_user), a propriedade, o animal, as
-- pesagens e os scores somem no fim.
--
-- Como rodar (staging/branch; em produção só com ordem do Lucas — mesmo com
-- ROLLBACK, é escrita dentro de transação):
--   psql "$SUPABASE_DB_URL_SERVICE" -f supabase/tests/000_setup.sql      # pgtap
--   psql "$SUPABASE_DB_URL_SERVICE" --single-transaction -v ON_ERROR_STOP=1 \
--        -f supabase/tests/171_score.sql
-- (fora do glob trigger_*.sql do run-all.sh de propósito: depende da 171.)
--
-- Conferência final pela API de verdade (session_user = authenticator), depois
-- de aplicar: entrar no portal com uma conta de TESTE (nunca FSJBE), registrar
-- uma pesagem em /animais/[id] → deve gravar; no Supabase → Logs → Postgres,
-- nenhum 42501 "session_replication_role".
--
-- Garante:
--   T1 a função canônica não usa mais o parâmetro privilegiado
--   T2 INSERT em weights como authenticated grava (era 42501)
--   T3 o score do animal é recalculado (v3.2, current)
--   T4 a certificação manual sobrevive ao upsert do score (refresh pulado,
--      mesma semântica do modo replica)
--   T5 a flag local não vaza para o resto da transação
--   T6 ramo vendido: pesagem em animal vendido grava e o score congela
--   T7 INSERT em animal_certifications como authenticated termina (sem laço)
--   T8 fora da janela do score o refresh de certificações continua valendo
-- =============================================================================

BEGIN;
SELECT plan(8);

-- ── Fixture: usuário auth → cliente (trigger) → propriedade → animal ────────
DO $$
DECLARE
  v_uid       uuid := gen_random_uuid();
  v_client_id uuid;
  v_prop_id   uuid := gen_random_uuid();
  v_animal_id uuid := gen_random_uuid();
BEGIN
  INSERT INTO auth.users (id, email, aud, role)
  VALUES (v_uid, 'teste-171-' || substring(v_uid::text, 1, 8) || '@test.local', 'authenticated', 'authenticated');

  -- handle_new_auth_user cria o cliente-stub com auth_user_id = v_uid
  SELECT id INTO v_client_id FROM public.clients WHERE auth_user_id = v_uid;
  IF v_client_id IS NULL THEN
    RAISE EXCEPTION 'fixture: handle_new_auth_user não criou o cliente';
  END IF;

  INSERT INTO public.properties (id, client_id, name, city, state)
  VALUES (v_prop_id, v_client_id, 'TEST_171_PROP', 'TestCity', 'GO');

  INSERT INTO public.animals (id, client_id, internal_code, sex, breed, status, current_property_id, birth_date)
  VALUES (v_animal_id, v_client_id, 'T171-' || substring(v_animal_id::text, 1, 6),
          'Female', 'Nelore', 'active', v_prop_id, current_date - 400);

  -- certificação "manual" (não recalculável pelo refresh) — sentinela do T4/T8
  INSERT INTO public.animal_certifications (animal_id, certification_code, certification_name, issued_at, status)
  VALUES (v_animal_id, 'TEST_171_MANUAL', 'Teste 171', now(), 'ACTIVE');

  PERFORM set_config('test.uid', v_uid::text, true);
  PERFORM set_config('test.animal_id', v_animal_id::text, true);
END $$;

-- T1 · estático
SELECT ok(
  (SELECT prosrc NOT ILIKE '%session_replication_role%'
     FROM pg_proc WHERE oid = 'public.calculate_agraas_score_v3(uuid,text,uuid,text)'::regprocedure),
  'T1 · calculate_agraas_score_v3 não usa session_replication_role'
);

-- ── A partir daqui: papel e JWT da API ───────────────────────────────────────
SELECT set_config('request.jwt.claims',
  json_build_object('sub', current_setting('test.uid'), 'role', 'authenticated')::text, true);
SELECT set_config('request.jwt.claim.sub', current_setting('test.uid'), true);
SET LOCAL ROLE authenticated;

-- T2 · pesagem pelo papel da API
SELECT lives_ok(
  format($q$INSERT INTO public.weights (animal_id, weight, weighing_date) VALUES (%L, 312.5, current_date - 30)$q$,
         current_setting('test.animal_id')),
  'T2 · INSERT em weights como authenticated grava (antes da 171: 42501)'
);

-- T5 · a flag foi restaurada ao sair do upsert
SELECT is(
  coalesce(current_setting('app.agraas_skip_cert_refresh', true), ''),
  '',
  'T5 · app.agraas_skip_cert_refresh não fica ligada depois do score'
);

RESET ROLE;

-- T3 · score recalculado
SELECT is(
  (SELECT score_status || '/' || algorithm_version FROM public.animal_scores
    WHERE animal_id = current_setting('test.animal_id')::uuid),
  'current/v3.2',
  'T3 · animal_scores atualizado pela pesagem (current, v3.2)'
);

-- T4 · refresh pulado dentro da janela do score
SELECT is(
  (SELECT count(*)::int FROM public.animal_certifications
    WHERE animal_id = current_setting('test.animal_id')::uuid AND certification_code = 'TEST_171_MANUAL'),
  1,
  'T4 · certificação manual sobrevive ao upsert do score'
);

-- T6 · ramo vendido, de novo pelo papel da API
SET LOCAL ROLE authenticated;
UPDATE public.animals SET status = 'sold' WHERE id = current_setting('test.animal_id')::uuid;
SELECT lives_ok(
  format($q$INSERT INTO public.weights (animal_id, weight, weighing_date) VALUES (%L, 330, current_date - 1)$q$,
         current_setting('test.animal_id')),
  'T6 · pesagem em animal vendido grava (UPDATE de score congelado sem 42501)'
);

-- T7 · certificação pelo papel da API: o score roda e o laço não abre
SELECT lives_ok(
  format($q$INSERT INTO public.animal_certifications (animal_id, certification_code, certification_name, issued_at, status)
            VALUES (%L, 'TEST_171_B', 'Teste 171 B', now(), 'ACTIVE')$q$,
         current_setting('test.animal_id')),
  'T7 · INSERT em animal_certifications termina (sem laço score ↔ certificações)'
);
RESET ROLE;

-- T8 · fora da janela: escrita direta em animal_scores ainda dispara o refresh,
-- que recria só as certificações calculadas (a manual sai — comportamento
-- anterior à 171, preservado).
UPDATE public.animal_scores SET updated_at = now()
 WHERE animal_id = current_setting('test.animal_id')::uuid;
SELECT is(
  (SELECT count(*)::int FROM public.animal_certifications
    WHERE animal_id = current_setting('test.animal_id')::uuid AND certification_code LIKE 'TEST_171_%'),
  0,
  'T8 · refresh de certificações continua valendo fora do upsert do score'
);

SELECT * FROM finish();
ROLLBACK;
