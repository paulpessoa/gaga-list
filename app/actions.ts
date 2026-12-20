'use server'

import { createClient } from '@/lib/supabase/server'

const PUSH_HOSTS = [
  'fcm.googleapis.com',
  'updates.push.services.mozilla.com',
  'web.push.apple.com'
]
const PUSH_HOST_SUFFIXES = ['.push.apple.com', '.notify.windows.com', '.push.services.mozilla.com']

function isKnownPushEndpoint(endpoint: unknown): boolean {
  if (typeof endpoint !== 'string') return false
  try {
    const url = new URL(endpoint)
    if (url.protocol !== 'https:') return false
    return (
      PUSH_HOSTS.includes(url.hostname) ||
      PUSH_HOST_SUFFIXES.some((suffix) => url.hostname.endsWith(suffix))
    )
  } catch {
    return false
  }
}

/**
 * Salva a assinatura de Push no perfil do usuário logado no Supabase.
 */
export async function subscribeUser(sub: PushSubscription) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) return { success: false, error: 'Não autenticado' }

  // O servidor envia o push para esta URL depois. Se qualquer endereço fosse aceito,
  // alguém poderia fazer o servidor chamar um site à escolha (SSRF). Só serviços de push reais.
  if (!isKnownPushEndpoint((sub as any)?.endpoint)) {
    return { success: false, error: 'Endereço de notificação inválido' }
  }

  // Usamos casting para 'any' porque os tipos locais do banco podem estar desatualizados
  // em relação à nova coluna push_subscription criada via migração.
  const { error } = await (supabase
    .from('profiles') as any)
    .update({ push_subscription: sub })
    .eq('id', user.id)

  if (error) {
    console.error('Erro ao salvar assinatura push:', error)
    return { success: false, error: error.message }
  }

  return { success: true }
}

/**
 * Remove a assinatura de Push.
 */
export async function unsubscribeUser() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) return { success: false }

  await (supabase
    .from('profiles') as any)
    .update({ push_subscription: null })
    .eq('id', user.id)

  return { success: true }
}
