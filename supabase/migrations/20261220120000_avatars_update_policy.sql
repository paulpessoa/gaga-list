-- Storage de avatares: UPDATE so nos arquivos da propria pasta.
--
-- A politica "Usuarios podem atualizar seus proprios arquivos" tinha
-- USING (bucket_id = 'avatars') sem checar a pasta. Qualquer usuario logado
-- enxergava a linha de qualquer avatar e podia move-lo para a propria pasta
-- (o WITH CHECK so olhava o destino), tirando a foto de outra pessoa.
-- Agora a pasta de origem e a de destino precisam ser a do usuario.

DROP POLICY IF EXISTS "Usuários podem atualizar seus próprios arquivos" ON storage.objects;
CREATE POLICY "Usuários podem atualizar seus próprios arquivos" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  )
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

-- Desfazer (se precisar):
--   DROP POLICY "Usuários podem atualizar seus próprios arquivos" ON storage.objects;
--   CREATE POLICY "Usuários podem atualizar seus próprios arquivos" ON storage.objects
--     FOR UPDATE TO authenticated
--     USING (bucket_id = 'avatars')
--     WITH CHECK ((storage.foldername(name))[1] = (auth.uid())::text);
