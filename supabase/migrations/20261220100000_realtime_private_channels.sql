-- Canais Realtime privados.
--
-- Antes, qualquer pessoa com a chave publica podia entrar em
-- list_presence_<id> (telefone e localizacao dos colegas), list_chat_<id> e
-- user_inbox_<id> (mensagens diretas). Agora o app abre esses canais com
-- `private: true` e estas politicas em realtime.messages decidem quem entra.
--
-- Ordem de aplicacao: rode ESTE SQL primeiro e so depois publique o app.
-- As politicas so valem para canais privados, entao aplicar antes nao muda nada
-- para o app antigo.

-- Leitura (receber): membros da lista nos canais da lista; cada pessoa so a
-- propria caixa de entrada.
DROP POLICY IF EXISTS "realtime: membros leem canais da lista" ON realtime.messages;
CREATE POLICY "realtime: membros leem canais da lista" ON realtime.messages
  FOR SELECT TO authenticated
  USING (
    CASE
      WHEN realtime.topic() ~ '^list_(presence|chat)_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        THEN public.is_list_owner(substring(realtime.topic() from '[0-9a-f-]{36}$')::uuid)
          OR public.is_list_collaborator(substring(realtime.topic() from '[0-9a-f-]{36}$')::uuid)
      ELSE false
    END
  );

DROP POLICY IF EXISTS "realtime: cada um le a propria caixa de entrada" ON realtime.messages;
CREATE POLICY "realtime: cada um le a propria caixa de entrada" ON realtime.messages
  FOR SELECT TO authenticated
  USING (realtime.topic() = 'user_inbox_' || (SELECT auth.uid())::text);

-- Escrita (enviar e anunciar presenca): membros da lista nos canais da lista;
-- na caixa de entrada de alguem, so quem divide uma lista com a pessoa.
DROP POLICY IF EXISTS "realtime: membros escrevem nos canais da lista" ON realtime.messages;
CREATE POLICY "realtime: membros escrevem nos canais da lista" ON realtime.messages
  FOR INSERT TO authenticated
  WITH CHECK (
    CASE
      WHEN realtime.topic() ~ '^list_(presence|chat)_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        THEN public.is_list_owner(substring(realtime.topic() from '[0-9a-f-]{36}$')::uuid)
          OR public.is_list_collaborator(substring(realtime.topic() from '[0-9a-f-]{36}$')::uuid)
      ELSE false
    END
  );

DROP POLICY IF EXISTS "realtime: colegas escrevem na caixa de entrada" ON realtime.messages;
CREATE POLICY "realtime: colegas escrevem na caixa de entrada" ON realtime.messages
  FOR INSERT TO authenticated
  WITH CHECK (
    CASE
      WHEN realtime.topic() ~ '^user_inbox_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        THEN realtime.topic() = 'user_inbox_' || (SELECT auth.uid())::text
          OR public.shares_list_with(substring(realtime.topic() from '[0-9a-f-]{36}$')::uuid)
      ELSE false
    END
  );

-- Desfazer (se precisar):
--   DROP POLICY "realtime: membros leem canais da lista" ON realtime.messages;
--   DROP POLICY "realtime: cada um le a propria caixa de entrada" ON realtime.messages;
--   DROP POLICY "realtime: membros escrevem nos canais da lista" ON realtime.messages;
--   DROP POLICY "realtime: colegas escrevem na caixa de entrada" ON realtime.messages;
