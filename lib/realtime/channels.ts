import type { SupabaseClient } from "@supabase/supabase-js"

type RealtimeClient = Pick<SupabaseClient<any, any, any>, "getChannels" | "channel" | "removeChannel">

const creating = new Map<string, Promise<unknown>>()
const sending = new Map<string, Promise<unknown>>()

/** Roda `fn` depois de tudo que já está na fila de `name`; uma falha não trava a fila. */
function inQueue<T>(queues: Map<string, Promise<unknown>>, name: string, fn: () => Promise<T>): Promise<T> {
  const previous = queues.get(name) ?? Promise.resolve()
  const run = previous.catch(() => undefined).then(fn)
  queues.set(name, run)
  const cleanup = () => {
    if (queues.get(name) === run) queues.delete(name)
  }
  run.then(cleanup, cleanup)
  return run
}

/**
 * Cria um canal Realtime novo, esperando o fechamento de qualquer canal antigo com o mesmo nome.
 *
 * PORQUÊ: o supabase-js (>= 2.100) devolve o canal que já existe com o mesmo nome, mesmo que
 * ele ainda esteja sendo fechado. Aí `.on("presence" | "postgres_changes")` falha com
 * "cannot add ... callbacks after subscribe()" e `.subscribe()` falha com "tried to subscribe
 * multiple times". Remover (e esperar) o antigo antes garante um canal limpo.
 */
export function freshChannel(
  supabase: RealtimeClient,
  name: string,
  options?: Parameters<RealtimeClient["channel"]>[1]
) {
  // Em fila por nome: duas chamadas simultâneas não podem criar o mesmo canal ao mesmo tempo.
  return inQueue(creating, name, async () => {
    const topic = `realtime:${name}`
    const antigos = supabase.getChannels().filter((c) => c.topic === topic)
    await Promise.all(antigos.map((c) => supabase.removeChannel(c)))
    return supabase.channel(name, options)
  })
}

/**
 * Envia um broadcast pontual para o canal de outra pessoa (ex.: `user_inbox_<id>`) e fecha o canal.
 *
 * PORQUÊ: o destinatário escuta pelo mesmo nome de canal, então o remetente precisa entrar nele.
 * Antes, duas mensagens seguidas ao mesmo colega reaproveitavam o canal ainda aberto e quebravam
 * o envio. Aqui cada envio espera o anterior fechar, tem tempo limite e rejeita a promessa se falhar (quem chama trata o erro).
 */
export function sendBroadcast(
  supabase: RealtimeClient,
  name: string,
  event: string,
  payload: Record<string, unknown>
): Promise<void> {
  return inQueue(sending, name, async () => {
    const channel = await freshChannel(supabase, name, { config: { private: true } })
    try {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("tempo esgotado ao entrar no canal")), 8000)
        channel.subscribe(async (status) => {
          if (status === "SUBSCRIBED") {
            clearTimeout(timer)
            try {
              await channel.send({ type: "broadcast", event, payload })
              resolve()
            } catch (err) {
              reject(err)
            }
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
            clearTimeout(timer)
            reject(new Error(`canal ${status}`))
          }
        })
      })
    } finally {
      await supabase.removeChannel(channel)
    }
  })
}
