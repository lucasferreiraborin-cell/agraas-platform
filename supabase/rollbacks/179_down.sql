-- Rollback da 179 (importação de animais em lote).
--
-- Parte SEGURA (padrão): remove as funções, os lotes e o vínculo
-- animals.import_batch_id, e devolve trigger_recalculate_score_v3 à definição
-- viva de 25/11. Os ANIMAIS e PESAGENS importados continuam no banco — só
-- perdem o vínculo com o lote (e, com ele, o "Desfazer" do histórico).
-- Se a ideia é remover o que foi importado, desfaça cada lote pela tela ANTES
-- de rodar este rollback.
--
-- Parte DESTRUTIVA (comentada): numero_registro e dados_importados guardam
-- dado de planilha que não existe em outro lugar. Só descomente com ordem
-- expressa do Lucas.
BEGIN;

DROP FUNCTION IF EXISTS public.recalcular_scores_importacao(uuid, integer);
DROP FUNCTION IF EXISTS public._importacao_alvo_score(uuid);
DROP FUNCTION IF EXISTS public.desfazer_importacao(uuid, text);
DROP FUNCTION IF EXISTS public.conferir_importacao(uuid);
DROP FUNCTION IF EXISTS public._importacao_desfazer(public.import_batches);
DROP FUNCTION IF EXISTS public._importacao_totais(uuid);
DROP FUNCTION IF EXISTS public.importar_animais_lote(uuid, jsonb, integer);
DROP FUNCTION IF EXISTS public.iniciar_importacao(text, jsonb, text, text, uuid, text);
DROP FUNCTION IF EXISTS public._importacao_posse(uuid, boolean);

CREATE OR REPLACE FUNCTION public.trigger_recalculate_score_v3()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_animal_id uuid; v_record_id uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_animal_id := OLD.animal_id; v_record_id := OLD.id;
  ELSE
    v_animal_id := NEW.animal_id; v_record_id := NEW.id;
  END IF;
  IF v_animal_id IS NOT NULL THEN
    PERFORM public.calculate_agraas_score_v3(v_animal_id, TG_TABLE_NAME, v_record_id, TG_OP);
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$function$;

DROP INDEX IF EXISTS public.animals_import_batch_idx;
ALTER TABLE public.animals DROP COLUMN IF EXISTS import_batch_id;

DROP TABLE IF EXISTS public.import_batch_itens;
DROP TABLE IF EXISTS public.import_batches;

-- A 180 (índice único) usa esta função: se a 180 estiver aplicada, rode
-- supabase/rollbacks/180_down.sql antes.
DROP FUNCTION IF EXISTS public.chave_codigo_animal(text);

-- ── DESTRUTIVO — só com ordem expressa ──────────────────────────────────────
-- ALTER TABLE public.animals DROP COLUMN IF EXISTS numero_registro;
-- ALTER TABLE public.animals DROP COLUMN IF EXISTS dados_importados;

COMMIT;
