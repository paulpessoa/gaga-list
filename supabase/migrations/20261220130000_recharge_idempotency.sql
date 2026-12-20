-- Recarga do Stripe creditada uma unica vez por sessao de checkout.
--
-- O webhook agora grava a recarga com model_used = 'stripe:<id da sessao>'
-- ANTES de somar o saldo. Este indice faz o banco recusar a segunda gravacao
-- (erro 23505), entao uma entrega duplicada ou simultanea do mesmo evento nao
-- credita duas vezes. Recargas antigas ('stripe-payment') ficam de fora.
--
-- Pode rodar a qualquer momento: sem o indice o webhook novo ainda confere antes
-- de gravar; com o indice a garantia vale tambem para entregas simultaneas.

CREATE UNIQUE INDEX IF NOT EXISTS ai_usage_logs_stripe_session_uniq
  ON public.ai_usage_logs (model_used)
  WHERE feature = 'recharge' AND model_used LIKE 'stripe:%';

-- Desfazer:
--   DROP INDEX IF EXISTS public.ai_usage_logs_stripe_session_uniq;
