-- ============================================================================
-- 184_down · Devolve as cópias apagadas pela 184 (D-11)
-- ============================================================================
-- Só faz sentido se o índice único da 180 NÃO estiver criado (com ele, as
-- cópias não voltam: mesmo código no mesmo cliente). Os triggers de INSERT de
-- animals (set_agraas_id*) só preenchem agraas_id quando vem vazio.
-- Só com ordem expressa do Lucas.
-- ============================================================================

BEGIN;

INSERT INTO public.animals (
  id, internal_code, birth_date, sex, breed, current_property_id, status, created_at, category,
  blood_type, sire_animal_id, dam_animal_id, updated_at, agraas_id, client_id, nickname, rfid,
  birth_weight, notes, rfid_device_type, conta_contabil, metodo_mensuracao, fair_value_unit,
  fair_value_last_calculated, import_batch_id, numero_registro, dados_importados
)
SELECT
  id, internal_code, birth_date, sex, breed, current_property_id, status, created_at, category,
  blood_type, sire_animal_id, dam_animal_id, updated_at, agraas_id, client_id, nickname, rfid,
  birth_weight, notes, rfid_device_type, conta_contabil, metodo_mensuracao, fair_value_unit,
  fair_value_last_calculated, import_batch_id, numero_registro, dados_importados
FROM public._backup_d11_animais
ON CONFLICT (id) DO NOTHING;

COMMIT;
