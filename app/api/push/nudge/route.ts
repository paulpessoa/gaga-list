import { NextResponse } from 'next/server'
import webpush from 'web-push'
import { createClient } from '@/lib/supabase/server'

// Configuração do Web Push
if (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
  webpush.setVapidDetails(
    'mailto:suporte@gagalist.com',
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY
  )
} else {
  console.warn('VAPID keys not configured. Push notifications will not work.')
}

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const { type, targetUserId, senderName, listId } = body
    const supabase = await createClient()

    // FLUXO 1: Buzinada (Nudge)
    if (!type || type === 'nudge') {
      const { data: profile, error } = await (supabase
        .from('profiles') as any)
        .select('push_subscription, allow_notifications')
        .eq('id', targetUserId)
        .single()

      if (error || !profile?.push_subscription || profile.allow_notifications === false) {
        return NextResponse.json({ success: false, message: 'Usuário não possui push ativo' })
      }

      const payload = JSON.stringify({
        title: 'Buzinada! 🔔',
        body: `${senderName} está te chamando na lista!`,
        icon: '/appstore-images/android/launchericon-192x192.png',
        badge: '/appstore-images/android/launchericon-48x48.png',
        vibrate: [200, 100, 200],
        url: `/app/lists/${listId}?openChat=true`
      })

      await webpush.sendNotification(profile.push_subscription as any, payload, {
        TTL: 60,
        urgency: 'high'
      })
      return NextResponse.json({ success: true })
    }

    return NextResponse.json({ error: 'Tipo de ação inválido' }, { status: 400 })

  } catch (error: any) {
    console.error('Erro na rota de notificações:', error)
    return NextResponse.json({ success: false, error: error.message }, { status: 500 })
  }
}
