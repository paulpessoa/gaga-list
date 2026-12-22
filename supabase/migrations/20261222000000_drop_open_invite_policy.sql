-- PORQUÊ: a política criada em 20260319030000 deixava qualquer pessoa com a
-- chave pública listar todos os convites (USING (true)) e entrar em listas
-- alheias. Ela já foi removida à mão em produção (dez/2026), mas nenhuma
-- migration registrava isso: um banco recriado voltaria a ter o furo.
-- Quem entra por convite usa join_list_via_token (SECURITY DEFINER).

DROP POLICY IF EXISTS "Qualquer um pode ler um token para validar" ON public.list_invite_tokens;

-- Conferência (deve listar só "Membros podem gerenciar tokens de convite"):
--   SELECT policyname, cmd, qual FROM pg_policies
--   WHERE schemaname = 'public' AND tablename = 'list_invite_tokens';
