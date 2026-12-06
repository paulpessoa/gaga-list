-- supabase/migrations/20261206090000_protect_profile_columns.sql
--
-- PORQUÊ: a política "Profiles: Update self" deixa o usuário logado atualizar
-- qualquer coluna do próprio perfil. Com a chave pública do app e o próprio
-- login, dava para chamar a API do Supabase direto e:
--   - virar admin (is_admin = true) e abrir o /admin;
--   - dar a si mesmo grãos infinitos (credits).
-- A política de INSERT tinha o mesmo furo para quem cria o próprio perfil.
--
-- Os endpoints de IA cobram grãos com o cliente do próprio usuário, então o
-- UPDATE de credits não pode ser proibido: só pode DIMINUIR. Aumentos (Stripe,
-- bônus de indicação) passam por service_role ou por função SECURITY DEFINER,
-- em que current_user não é 'authenticated' nem 'anon'.

CREATE OR REPLACE FUNCTION public.guard_profile_protected_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- service_role, postgres e funções SECURITY DEFINER seguem livres.
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.is_admin := FALSE;
    NEW.credits := LEAST(COALESCE(NEW.credits, 50), 50);
    RETURN NEW;
  END IF;

  IF NEW.is_admin IS DISTINCT FROM OLD.is_admin THEN
    RAISE EXCEPTION 'is_admin só pode ser alterado pelo servidor'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.credits IS DISTINCT FROM OLD.credits
     AND COALESCE(NEW.credits, 0) > COALESCE(OLD.credits, 0) THEN
    RAISE EXCEPTION 'grãos só podem ser adicionados pelo servidor'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_profile_protected_columns ON public.profiles;
CREATE TRIGGER guard_profile_protected_columns
BEFORE INSERT OR UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.guard_profile_protected_columns();

-- Conferência depois de aplicar (rodar no SQL Editor; deve listar só os admins esperados):
--   SELECT id, email, is_admin, credits FROM public.profiles
--   WHERE is_admin OR credits > 1000 ORDER BY credits DESC;
