-- Politica de colaboradores: colaborador nao mexe nos outros membros.
--
-- Em producao existia "Gerenciamento de colaboradores" (FOR ALL) liberando
-- INSERT, UPDATE e DELETE para dono OU colaborador. As politicas permissivas
-- se somam, entao ela anulava a "Collab: Delete self or owner delete any":
-- qualquer colaborador podia remover os outros ou trocar o papel de alguem.
--
-- Depois desta migration:
--   SELECT  dono e colaboradores da lista (sem mudanca)
--   INSERT  dono e colaboradores convidam (crescimento viral), mas so como 'editor'
--   UPDATE  ninguem pelo navegador (o app nao usa; service_role continua podendo)
--   DELETE  a propria pessoa sai, ou o dono remove (sem mudanca)
-- Entrar por QR Code usa join_list_via_token (SECURITY DEFINER) e nao muda.

DROP POLICY IF EXISTS "Gerenciamento de colaboradores" ON public.list_collaborators;

DROP POLICY IF EXISTS "Collab: Insert" ON public.list_collaborators;
CREATE POLICY "Collab: Insert" ON public.list_collaborators
  FOR INSERT
  WITH CHECK (
    (public.is_list_owner(list_id) OR public.is_list_collaborator(list_id))
    AND role = 'editor'
  );

-- Desfazer (se precisar):
--   CREATE POLICY "Gerenciamento de colaboradores" ON public.list_collaborators
--     FOR ALL USING (public.is_list_owner(list_id) OR public.is_list_collaborator(list_id));
--   DROP POLICY "Collab: Insert" ON public.list_collaborators;
--   CREATE POLICY "Collab: Insert" ON public.list_collaborators
--     FOR INSERT WITH CHECK (public.is_list_owner(list_id) OR public.is_list_collaborator(list_id));
