-- 187_down · devolve a fazenda demo ao lucas@agraas.com.br (admin) e a ficha vazia ao demo@.
-- Só com ordem expressa do Lucas.
BEGIN;
SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true);
UPDATE public.clients SET auth_user_id = NULL WHERE id = '015c9949-160b-4031-accc-a595663ad501';
UPDATE public.clients
   SET auth_user_id = '816a377b-1336-4c10-b4fc-35b675fe4596', role = 'admin', name = 'Lucas', email = 'lucas@agraas.com.br'
 WHERE id = '79c94a7e-b233-4e85-9d72-6d08477c21c9';
UPDATE public.clients
   SET auth_user_id = 'bd5ae110-d6b2-4b3f-b26f-1882d00f0827', role = 'client', name = 'demo', email = 'demo@agraas.com.br'
 WHERE id = '015c9949-160b-4031-accc-a595663ad501';
COMMIT;
