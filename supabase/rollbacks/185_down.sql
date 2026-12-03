-- 185_down · desfaz a classificação da conta demo (volta a categoria para vazio
-- nas contas classificadas pela 185 e remove a categoria criada se não estiver em uso).
-- Só com ordem expressa do Lucas. Não distingue categoria posta à mão depois da 185.
BEGIN;
UPDATE public.titulos_financeiros
   SET categoria_id = NULL
 WHERE client_id = '79c94a7e-b233-4e85-9d72-6d08477c21c9'
   AND descricao NOT ILIKE 'Diarista%';
DELETE FROM public.categorias_gerenciais c
 WHERE c.client_id = '79c94a7e-b233-4e85-9d72-6d08477c21c9'
   AND c.nome = 'Arrendamento de terra e pasto'
   AND NOT EXISTS (SELECT 1 FROM public.titulos_financeiros t WHERE t.categoria_id = c.id)
   -- 03/12: a coluna de products é categoria_gerencial_id (181); categoria_id não existe.
   AND NOT EXISTS (SELECT 1 FROM public.products p WHERE p.categoria_gerencial_id = c.id);
COMMIT;
