-- ============================================================================
-- 187 · Conta de demonstração própria, SEM poder de administrador
-- ============================================================================
-- Até aqui a fazenda demo (client 79c94a7e-…) estava ligada ao login
-- lucas@agraas.com.br, que é o ÚNICO admin: quem entrasse com ele via, na
-- plataforma de rastreio, nomes e dados de clientes reais (FSJBE inclusive).
-- Para mandar link e login a parceiro (iBoi), a demo precisa de login próprio
-- sem admin — a RLS passa a mostrar só a fazenda demo.
--
-- O que faz (2 linhas de public.clients, nada mais):
--   1. a fazenda demo passa a ser do usuário demo@agraas.com.br (criado pelo
--      Auth admin em 02/12/2026; o trigger handle_new_auth_user criou para ele
--      uma ficha vazia, 015c9949-…), com papel 'client' e nome de fazenda;
--   2. essa ficha vazia passa a ser a do lucas@agraas.com.br, com papel 'admin'
--      (is_admin() olha clients.role do auth.uid(): o Lucas continua admin).
-- Dados da demo, de outros clientes e criado_por históricos não mudam.
-- Guardas: aborta se qualquer premissa não bater (dono atual, ficha vazia).
-- Reaplicar não faz nada (detecta o estado final).
-- Pedido do Lucas (02/12/2026): link e login para o Felippe explorar o Gestão.
-- Rollback: supabase/rollbacks/187_down.sql
-- ============================================================================

BEGIN;

DO $demo187$
DECLARE
  v_demo  constant uuid := '79c94a7e-b233-4e85-9d72-6d08477c21c9';
  v_stub  constant uuid := '015c9949-160b-4031-accc-a595663ad501';
  v_lucas constant uuid := '816a377b-1336-4c10-b4fc-35b675fe4596';
  v_user  constant uuid := 'bd5ae110-d6b2-4b3f-b26f-1882d00f0827';
  v_dados integer;
BEGIN
  -- Já aplicada?
  IF EXISTS (SELECT 1 FROM public.clients WHERE id = v_demo AND auth_user_id = v_user)
     AND EXISTS (SELECT 1 FROM public.clients WHERE id = v_stub AND auth_user_id = v_lucas AND role = 'admin') THEN
    RAISE NOTICE '187 já aplicada.';
    RETURN;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.clients WHERE id = v_demo AND auth_user_id = v_lucas) THEN
    RAISE EXCEPTION '187 abortada: a fazenda demo não está ligada ao lucas@agraas.com.br.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = v_user AND lower(email) = 'demo@agraas.com.br') THEN
    RAISE EXCEPTION '187 abortada: usuário demo@agraas.com.br não encontrado.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.clients WHERE id = v_stub AND auth_user_id = v_user) THEN
    RAISE EXCEPTION '187 abortada: ficha vazia do usuário demo não encontrada.';
  END IF;
  SELECT (SELECT count(*) FROM public.titulos_financeiros WHERE client_id = v_stub)
       + (SELECT count(*) FROM public.animals WHERE client_id = v_stub)
       + (SELECT count(*) FROM public.centros_custo WHERE client_id = v_stub)
       + (SELECT count(*) FROM public.properties WHERE client_id = v_stub)
    INTO v_dados;
  IF v_dados > 0 THEN
    RAISE EXCEPTION '187 abortada: a ficha do usuário demo já tem dados (%).', v_dados;
  END IF;

  -- clients_protege_colunas_sensiveis (163) só deixa trocar auth_user_id/role
  -- como admin ou service_role. Migration não tem usuário logado: marca esta
  -- transação como operação de sistema e desmarca no fim (set_config local).
  PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);

  -- auth_user_id e email são únicos: solta o Lucas da demo (e o e-mail dele,
  -- com um valor provisório) antes de religar.
  UPDATE public.clients SET auth_user_id = NULL, email = 'troca-187@agraas.invalid' WHERE id = v_demo;

  UPDATE public.clients
     SET auth_user_id = v_lucas, role = 'admin', name = 'Lucas (admin)', email = 'lucas@agraas.com.br'
   WHERE id = v_stub;

  UPDATE public.clients
     SET auth_user_id = v_user, role = 'client', name = 'Fazenda Boa Vista (demonstração)', email = 'demo@agraas.com.br'
   WHERE id = v_demo;

  PERFORM set_config('request.jwt.claims', '{}', true);

  RAISE NOTICE '187: demo ligada ao demo@agraas.com.br (client); lucas@agraas.com.br segue admin numa ficha própria.';
END
$demo187$;

COMMIT;
