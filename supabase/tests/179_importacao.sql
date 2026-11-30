-- =============================================================================
-- 179_importacao.sql · Importação de animais em lote (import_batches + RPCs)
-- =============================================================================
-- Tudo pelo papel da API (authenticated + JWT de um usuário de TESTE criado
-- aqui), em BEGIN … ROLLBACK. Nunca usa dado de cliente real.
--
-- Como rodar (staging/branch, com 179 aplicada; 171 opcional):
--   psql "$SUPABASE_DB_URL_SERVICE" -f supabase/tests/000_setup.sql
--   psql "$SUPABASE_DB_URL_SERVICE" --single-transaction -v ON_ERROR_STOP=1 \
--        -f supabase/tests/179_importacao.sql
--
-- Concorrência de verdade (duas sessões) — roteiro manual, 2 terminais psql:
--   S1: BEGIN; SET ROLE authenticated; <claims>; SELECT importar_animais_lote(...);  -- não dá COMMIT
--   S2: (mesmo cliente) SELECT importar_animais_lote(...) de OUTRO lote
--       → fica esperando a trava pg_advisory_xact_lock(179, cliente);
--   S1: COMMIT → S2 continua e enxerga os animais de S1 como "já cadastrados".
--   Resultado esperado: 0 códigos repetidos. Na prática o 2º lote nem abre:
--   iniciar_importacao recusa com importacao_em_andamento (T3 abaixo).
--
-- Garante:
--   T1  chave_codigo_animal = lib/importacao/codigo.ts (mesma tabela de casos)
--   T2  iniciar_importacao abre o lote
--   T3  2º lote simultâneo do mesmo cliente é recusado (importacao_em_andamento)
--   T4  bloco grava 3 animais (mãe antes da filha), genealogia e 1 pesagem
--   T5  reenvio do mesmo bloco não grava de novo (idempotente)
--   T6  conferência bate e conclui o lote
--   T7  carga repetida: 0 novos, 3 já cadastrados, nenhum código duplicado
--   T8  desfazer o 1º lote com um lote posterior em pé é recusado (LIFO)
--   T9  desfazer na ordem certa devolve o banco: 0 animais, 0 pesagens
--   T10 prévia errada → conferência não bate → desfeita sozinha, nada fica
--   T11 outro cliente não grava no lote alheio (forbidden)
--   T12 anon não executa as RPCs
-- =============================================================================

BEGIN;
SELECT plan(16);

DO $$
DECLARE
  v_uid  uuid := gen_random_uuid();
  v_uid2 uuid := gen_random_uuid();
  v_cli  uuid;
  v_prop uuid := gen_random_uuid();
BEGIN
  INSERT INTO auth.users (id, email, aud, role) VALUES
    (v_uid,  'teste-179-a-' || substring(v_uid::text, 1, 8)  || '@test.local', 'authenticated', 'authenticated'),
    (v_uid2, 'teste-179-b-' || substring(v_uid2::text, 1, 8) || '@test.local', 'authenticated', 'authenticated');
  SELECT id INTO v_cli FROM public.clients WHERE auth_user_id = v_uid;
  INSERT INTO public.properties (id, client_id, name, city, state) VALUES (v_prop, v_cli, 'TEST_179_PROP', 'TestCity', 'GO');
  PERFORM set_config('test.uid', v_uid::text, true);
  PERFORM set_config('test.uid2', v_uid2::text, true);
  PERFORM set_config('test.cli', v_cli::text, true);
  PERFORM set_config('test.prop', v_prop::text, true);
END $$;

-- T1 · chave (mesmos casos de __tests__/importacao-normalizar.test.ts)
SELECT is(
  (SELECT string_agg(coalesce(public.chave_codigo_animal(v), '<null>'), '|' ORDER BY o)
     FROM unnest(ARRAY['A123','a123',' A 123 ','A0123','0123','1031/026','01031/26','A099/06/02','00','1000','A0',
                       'A-007','ber 001', E'A 123', E'A\t12', 'Ａ１２３','10/05','0101','','   '])
          WITH ORDINALITY AS t(v, o)),
  'A123|A123|A123|A123|123|1031/26|1031/26|A99/6/2|0|1000|A0|A-7|BER1|A123|A12|A123|10/5|101|<null>|<null>',
  'T1 · chave_codigo_animal igual à regra do motor'
);

-- Papel e JWT da API (cliente A)
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('test.uid'), 'role', 'authenticated')::text, true);
SELECT set_config('request.jwt.claim.sub', current_setting('test.uid'), true);
SET LOCAL ROLE authenticated;

-- Prévia de 3 animais: mãe 1031, filha 1031/26 (mãe vinculada), touro T-01 com pesagem.
SELECT set_config('test.totais', '{"linhas_validas":3,"novos":3,"existentes":0,"machos":1,"femeas":2,"sem_sexo":0,
  "por_categoria":{"Vaca":1,"Bezerra":1,"Touro reprodutor":1},"pesagens":1,"soma_peso_kg":612.5,"com_pai":0,"com_mae":1}', true);
SELECT set_config('test.bloco1', '[
  {"linha":5,"codigo":"1031","sexo":"Female","nascimento":"2019-03-10","raca":"Nelore","categoria":"Vaca","status":"active","extras":{"pasto":"P1"}},
  {"linha":6,"codigo":"1031/26","sexo":"Female","nascimento":"2026-02-01","raca":"Nelore","categoria":"Bezerra","mae_codigo":"1031","extras":{"mae_inferida":"1031"}}
]', true);
SELECT set_config('test.bloco2', '[
  {"linha":7,"codigo":"T-01","sexo":"Male","nascimento":"2020-01-15","raca":"Nelore","categoria":"Touro reprodutor","peso":612.5,"data_peso":"2026-10-01"}
]', true);

-- T2 · abre o lote
SELECT lives_ok(
  format($q$SELECT set_config('test.lote1', public.iniciar_importacao('teste-179.xlsx', %L::jsonb, 'xlsx', 'multbovinos', %L::uuid)::text, true)$q$,
         current_setting('test.totais'), current_setting('test.prop')),
  'T2 · iniciar_importacao abre o lote'
);

-- T3 · segunda carga simultânea
SELECT throws_ok(
  format($q$SELECT public.iniciar_importacao('outra-aba.xlsx', %L::jsonb)$q$, current_setting('test.totais')),
  'P0001', 'importacao_em_andamento',
  'T3 · 2º lote do mesmo cliente com um em andamento é recusado'
);

-- T4 · blocos (mãe no bloco 1, antes da filha; touro com pesagem no bloco 2)
SELECT is(
  (public.importar_animais_lote(current_setting('test.lote1')::uuid, current_setting('test.bloco1')::jsonb, 1) ->> 'criados')::int,
  2, 'T4a · bloco 1 cria 2 animais');
SELECT is(
  (public.importar_animais_lote(current_setting('test.lote1')::uuid, current_setting('test.bloco2')::jsonb, 2) ->> 'pesagens_criadas')::int,
  1, 'T4b · bloco 2 cria a pesagem');
SELECT is(
  (SELECT count(*)::int FROM public.animals f JOIN public.animals m ON m.id = f.dam_animal_id
    WHERE f.client_id = current_setting('test.cli')::uuid AND f.internal_code = '1031/26' AND m.internal_code = '1031'),
  1, 'T4c · filha vinculada à mãe');

-- T5 · reenvio do bloco 1 (resposta perdida)
SELECT is(
  (public.importar_animais_lote(current_setting('test.lote1')::uuid, current_setting('test.bloco1')::jsonb, 1) ->> 'repetido')::boolean,
  true, 'T5 · reenvio do bloco 1 devolve o resultado gravado (repetido)');

-- T6 · conferência
SELECT is(
  (public.conferir_importacao(current_setting('test.lote1')::uuid) ->> 'bateu')::boolean,
  true, 'T6 · conferência bate com a prévia');

-- T7 · carga repetida (mesmo arquivo de novo)
SELECT set_config('test.totais2', '{"linhas_validas":3,"novos":0,"existentes":3,"machos":1,"femeas":2,"sem_sexo":0,
  "por_categoria":{"Vaca":1,"Bezerra":1,"Touro reprodutor":1},"pesagens":1,"soma_peso_kg":612.5,"com_pai":0,"com_mae":1}', true);
SELECT set_config('test.lote2', public.iniciar_importacao('teste-179.xlsx', current_setting('test.totais2')::jsonb)::text, true);
SELECT public.importar_animais_lote(current_setting('test.lote2')::uuid, current_setting('test.bloco1')::jsonb, 1);
SELECT public.importar_animais_lote(current_setting('test.lote2')::uuid, current_setting('test.bloco2')::jsonb, 2);
SELECT is(
  (public.conferir_importacao(current_setting('test.lote2')::uuid) ->> 'bateu')::boolean,
  true, 'T7a · carga repetida confere (0 novos, 3 já cadastrados)');
SELECT is(
  (SELECT count(*)::int FROM public.animals WHERE client_id = current_setting('test.cli')::uuid),
  3, 'T7b · nenhum animal duplicado');
SELECT is(
  (SELECT count(*)::int FROM public.weights w JOIN public.animals a ON a.id = w.animal_id
    WHERE a.client_id = current_setting('test.cli')::uuid),
  1, 'T7c · nenhuma pesagem duplicada');

-- T8 · LIFO
SELECT throws_ok(
  format($q$SELECT public.desfazer_importacao(%L::uuid)$q$, current_setting('test.lote1')),
  'P0001', 'importacao_posterior',
  'T8 · desfazer o 1º lote com o 2º em pé é recusado');

-- T9 · desfazer na ordem certa
SELECT public.desfazer_importacao(current_setting('test.lote2')::uuid);
SELECT public.desfazer_importacao(current_setting('test.lote1')::uuid);
SELECT is(
  (SELECT count(*)::int FROM public.animals WHERE client_id = current_setting('test.cli')::uuid),
  0, 'T9 · desfazer devolve o banco ao estado anterior (0 animais)');

-- T10 · prévia errada (promete 99 novos) → desfeita sozinha
SELECT set_config('test.lote3', public.iniciar_importacao('errada.xlsx',
  (current_setting('test.totais')::jsonb || '{"novos":99}'::jsonb))::text, true);
SELECT public.importar_animais_lote(current_setting('test.lote3')::uuid, current_setting('test.bloco1')::jsonb, 1);
SELECT public.importar_animais_lote(current_setting('test.lote3')::uuid, current_setting('test.bloco2')::jsonb, 2);
-- (resultado guardado antes: a contagem no mesmo SELECT veria o snapshot de antes do desfazer)
SELECT set_config('test.conf3', public.conferir_importacao(current_setting('test.lote3')::uuid)::text, true);
SELECT is(
  (current_setting('test.conf3')::jsonb ->> 'bateu')::boolean = false
    AND (SELECT count(*) FROM public.animals WHERE client_id = current_setting('test.cli')::uuid) = 0,
  true, 'T10 · conferência que não bate desfaz a carga inteira');

-- T11 · outro cliente
SELECT set_config('test.lote4', public.iniciar_importacao('cliente-a.xlsx', current_setting('test.totais')::jsonb)::text, true);
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('test.uid2'), 'role', 'authenticated')::text, true);
SELECT set_config('request.jwt.claim.sub', current_setting('test.uid2'), true);
SELECT throws_ok(
  format($q$SELECT public.importar_animais_lote(%L::uuid, %L::jsonb, 1)$q$, current_setting('test.lote4'), current_setting('test.bloco1')),
  'P0001', 'forbidden: cross-tenant access',
  'T11 · cliente B não grava no lote do cliente A');

RESET ROLE;

-- T12 · anon sem EXECUTE
SELECT ok(
  NOT has_function_privilege('anon', 'public.importar_animais_lote(uuid, jsonb, integer)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.iniciar_importacao(text, jsonb, text, text, uuid, text)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'public._importacao_desfazer(public.import_batches)', 'EXECUTE'),
  'T12 · anon não executa as RPCs; authenticated não executa as internas');

SELECT * FROM finish();
ROLLBACK;
