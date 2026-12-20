-- Convite por QR Code: validade maxima de 24h e autoria verdadeira.
--
-- A politica "Membros podem gerenciar tokens de convite" (FOR ALL) nao tinha
-- WITH CHECK, entao qualquer membro podia gravar um token com expires_at no
-- ano 2100 (convite que nunca vence) e created_by de outra pessoa.
-- O app so manda list_id e created_by; a validade vem do DEFAULT (24h).

DROP POLICY IF EXISTS "Membros podem gerenciar tokens de convite" ON public.list_invite_tokens;
CREATE POLICY "Membros podem gerenciar tokens de convite" ON public.list_invite_tokens
  FOR ALL
  USING (public.is_list_owner(list_id) OR public.is_list_collaborator(list_id))
  WITH CHECK (
    (public.is_list_owner(list_id) OR public.is_list_collaborator(list_id))
    AND created_by = (SELECT auth.uid())
    AND expires_at <= now() + interval '25 hours'
  );

-- Desfazer:
--   DROP POLICY "Membros podem gerenciar tokens de convite" ON public.list_invite_tokens;
--   CREATE POLICY "Membros podem gerenciar tokens de convite" ON public.list_invite_tokens
--     FOR ALL USING (public.is_list_owner(list_id) OR public.is_list_collaborator(list_id));
