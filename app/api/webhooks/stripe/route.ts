import { NextResponse } from 'next/server';
import Stripe from 'stripe';
import { supabaseServerClient } from '@/lib/supabase/server';
import { headers } from 'next/headers';

const stripe = process.env.STRIPE_SECRET_KEY 
  ? new Stripe(process.env.STRIPE_SECRET_KEY, {
      apiVersion: '2024-12-18.acacia' as any,
    })
  : null;

const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

/**
 * POST /api/webhooks/stripe
 * Recebe notificações de eventos do Stripe para processar pagamentos.
 * 
 * PORQUÊ: O Webhook é o método mais seguro para entregar produtos digitais (grãos),
 * pois garante que o crédito só ocorra após a confirmação real do pagamento pelo Stripe,
 * independente de quedas de conexão no navegador do usuário.
 */
export async function POST(request: Request) {
  if (!stripe || !webhookSecret) {
    console.error('Stripe ou Webhook Secret não configurados.');
    return NextResponse.json({ error: 'Configuração pendente' }, { status: 500 });
  }

  const body = await request.text();
  const sig = (await headers()).get('stripe-signature') as string;

  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(body, sig, webhookSecret);
  } catch (err: any) {
    console.error(`❌ Erro na assinatura do Webhook: ${err.message}`);
    return NextResponse.json({ error: `Webhook Error: ${err.message}` }, { status: 400 });
  }

  // checkout.session.completed vale para cartão. Pix e boleto só confirmam depois,
  // em async_payment_succeeded; nos dois casos só credita se o pagamento está "paid".
  if (
    event.type === 'checkout.session.completed' ||
    event.type === 'checkout.session.async_payment_succeeded'
  ) {
    const session = event.data.object as Stripe.Checkout.Session;

    if (session.payment_status !== 'paid') {
      return NextResponse.json({ received: true });
    }

    // Extraímos os dados que salvamos nos metadados durante a criação da sessão
    const userId = session.metadata?.userId;
    const grainsToAdd = parseInt(session.metadata?.grains || '0');

    if (!userId || isNaN(grainsToAdd)) {
      console.error('Dados de usuário ou grãos ausentes nos metadados da sessão.');
      return NextResponse.json({ error: 'Metadados inválidos' }, { status: 400 });
    }

    // O Stripe reenvia o mesmo evento (timeout, 5xx, ou os dois eventos de uma compra).
    // A sessão de checkout é a chave: cada uma credita uma única vez.
    const claim = `stripe:${session.id}`;
    const { data: already } = await supabaseServerClient
      .from('ai_usage_logs')
      .select('id')
      .eq('feature', 'recharge')
      .eq('model_used', claim)
      .limit(1);
    if (already && already.length > 0) {
      return NextResponse.json({ received: true, duplicate: true });
    }

    console.log(`🔔 Pagamento confirmado! Adicionando ${grainsToAdd} grãos ao usuário ${userId}`);

    try {
      // 1. Registra a recarga primeiro: é o que marca a sessão como já creditada.
      //    Com o índice único de 20261220130000 uma entrega simultânea falha aqui (23505).
      const { error: claimError } = await supabaseServerClient
        .from('ai_usage_logs')
        .insert({
          user_id: userId,
          feature: 'recharge',
          cost: -grainsToAdd, // Custo negativo indica ganho de créditos
          model_used: claim
        });

      if (claimError) {
        if (claimError.code === '23505') {
          return NextResponse.json({ received: true, duplicate: true });
        }
        throw claimError;
      }

      // 2. Soma o saldo sem sobrescrever gasto concorrente (compare-and-set).
      let credited = false;
      for (let attempt = 0; attempt < 5 && !credited; attempt++) {
        const { data: profile, error: fetchError } = await supabaseServerClient
          .from('profiles')
          .select('credits')
          .eq('id', userId)
          .single();
        if (fetchError) throw fetchError;

        const current = profile?.credits ?? 0;
        let update = supabaseServerClient
          .from('profiles')
          .update({ credits: current + grainsToAdd })
          .eq('id', userId);
        update = profile?.credits == null ? update.is('credits', null) : update.eq('credits', current);

        const { data: updated, error: updateError } = await update.select('id');
        if (updateError) throw updateError;
        credited = !!updated?.length;
      }

      if (!credited) {
        throw new Error('saldo mudou durante a recarga, tentativas esgotadas');
      }

      console.log(`✅ Sucesso! Usuário ${userId} recebeu ${grainsToAdd} grãos.`);
    } catch (err: any) {
      // Desfaz a marca para o Stripe poder reenviar e a recarga não ficar perdida.
      await supabaseServerClient
        .from('ai_usage_logs')
        .delete()
        .eq('feature', 'recharge')
        .eq('model_used', claim);
      console.error(`❌ Erro ao atualizar créditos no banco: ${err.message}`);
      return NextResponse.json({ error: 'Erro ao processar saldo' }, { status: 500 });
    }
  }

  return NextResponse.json({ received: true });
}
