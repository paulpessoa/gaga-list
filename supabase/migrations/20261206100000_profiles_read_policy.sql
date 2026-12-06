-- supabase/migrations/20261206100000_profiles_read_policy.sql
--
-- PORQUÊ: as políticas "Profiles: Public read" (20260319010600) e
-- "Profiles: Read" (20260319010700) liberam SELECT em profiles com USING (true).
-- Políticas do mesmo comando são combinadas com OR, então a política restrita
-- "Profiles: Visibility between colleagues" não servia para nada: qualquer
-- pessoa com a chave pública (anon) lia e-mail, telefone, last_lat/last_lng e
-- push_subscription de todos os perfis.
--
-- Depois desta migration, um perfil só pode ser lido:
--   1. pelo próprio usuário;
--   2. por quem divide pelo menos uma lista com ele (dono ou colaborador);
--   3. por admin (public.is_admin()).
-- service_role (admin, métricas, MCP, convite por e-mail no servidor) ignora RLS
-- e não muda.
--
-- O DROP é por nome e com IF EXISTS porque o histórico de migrations e o banco
-- de produção podem ter divergido (as migrations 20260319010700/010800 apagam
-- todas as políticas de profiles em loop). Rodar de novo não causa erro.

-- 1. Remover toda leitura pública conhecida
DROP POLICY IF EXISTS "Profiles: Public read" ON public.profiles;
DROP POLICY IF EXISTS "Profiles: Read" ON public.profiles;
DROP POLICY IF EXISTS "Perfis são públicos para leitura" ON public.profiles;
-- Existe em produção (conferido no painel em 06/12/2026): leitura aberta a qualquer usuário logado.
DROP POLICY IF EXISTS "Authenticated users can read profiles" ON public.profiles;

-- 2. Função auxiliar: o usuário logado divide alguma lista com target?
-- SECURITY DEFINER para não depender do RLS de lists/list_collaborators dentro
-- da política de profiles (evita recursão e cadeia de políticas).
-- Cobre os dois lados: colaborador vê o dono da lista e o dono vê os
-- colaboradores. A versão anterior da política só olhava list_collaborators,
-- então o colaborador não via o perfil do dono.
CREATE OR REPLACE FUNCTION public.shares_list_with(target UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.lists l
    WHERE (
        l.owner_id = auth.uid()
        OR EXISTS (
          SELECT 1 FROM public.list_collaborators me
          WHERE me.list_id = l.id AND me.user_id = auth.uid()
        )
      )
      AND (
        l.owner_id = target
        OR EXISTS (
          SELECT 1 FROM public.list_collaborators them
          WHERE them.list_id = l.id AND them.user_id = target
        )
      )
  );
$$;

REVOKE ALL ON FUNCTION public.shares_list_with(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.shares_list_with(UUID) FROM anon;
GRANT EXECUTE ON FUNCTION public.shares_list_with(UUID) TO authenticated;

-- 3. Políticas de leitura (só para usuários logados)
DROP POLICY IF EXISTS "Profiles: Read self" ON public.profiles;
CREATE POLICY "Profiles: Read self" ON public.profiles
  FOR SELECT
  TO authenticated
  USING (id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Profiles: Visibility between colleagues" ON public.profiles;
CREATE POLICY "Profiles: Visibility between colleagues" ON public.profiles
  FOR SELECT
  TO authenticated
  USING (public.shares_list_with(id));

-- is_admin() é SECURITY DEFINER e lê profiles como dono da tabela, sem passar
-- por esta política (sem recursão).
DROP POLICY IF EXISTS "Profiles: Admin read" ON public.profiles;
CREATE POLICY "Profiles: Admin read" ON public.profiles
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- Conferência depois de aplicar (rodar no SQL Editor). Deve listar só
-- "Profiles: Read self", "Profiles: Visibility between colleagues" e
-- "Profiles: Admin read" como SELECT, nenhuma com qual = 'true':
--   SELECT policyname, cmd, roles, qual FROM pg_policies
--   WHERE schemaname = 'public' AND tablename = 'profiles' ORDER BY cmd, policyname;
