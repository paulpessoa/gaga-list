import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js"
import { freshChannel } from "./channels"

type RealtimeClient = Pick<SupabaseClient<any, any, any>, "getChannels" | "channel" | "removeChannel">

type PresenceState = Record<string, any[]>

export interface PresenceListeners {
  /** Chamado a cada sincronização da presença (e uma vez ao entrar, se o canal já estiver ativo). */
  onState: (state: PresenceState) => void
  /** Chamado quando outro usuário manda um "nudge" por broadcast. */
  onNudge: (payload: any) => void
  /** Chamado quando o canal fica ativo; é a hora de anunciar a própria presença. */
  onJoined: () => void
}

export interface PresenceHandle {
  /** Anuncia a própria presença (perfil e localização). Ignorado se o canal ainda não está ativo. */
  track: (data: Record<string, unknown>) => void
  /** Envia um broadcast pelo canal da lista. Ignorado se o canal ainda não está ativo. */
  send: (event: string, payload: Record<string, unknown>) => void
  /** Solta o canal; o último a soltar fecha de verdade. */
  release: () => void
}

interface Entry {
  key: string
  channel: RealtimeChannel | null
  refs: number
  listeners: Set<PresenceListeners>
}

const entries = new Map<string, Entry>()
// Abrir e fechar canais acontece em fila: um canal novo só nasce depois que o antigo fechou.
let queue: Promise<unknown> = Promise.resolve()

const enqueue = (fn: () => Promise<void>) => {
  queue = queue.then(fn).catch((err) => console.error("[presence] falha no canal", err))
}

/**
 * Entra no canal de presença de uma lista, compartilhando um único canal entre todos os
 * componentes que usam a mesma lista (página, mapa e modal de compartilhar).
 *
 * PORQUÊ: o supabase-js (>= 2.100) devolve o canal que já existe com o mesmo nome, e não
 * aceita `.on()` nem um segundo `.subscribe()` num canal já inscrito. Com dois componentes
 * pedindo o mesmo canal, o segundo quebrava com "cannot add `presence` callbacks ... after
 * `subscribe()`". Aqui só o primeiro cria o canal; os outros se registram como ouvintes, e o
 * canal fecha quando o último sai.
 */
export function acquirePresence(
  supabase: RealtimeClient,
  listId: string,
  userId: string,
  listeners: PresenceListeners
): PresenceHandle {
  const key = `${listId}:${userId}`
  let entry = entries.get(key)

  if (!entry) {
    const created: Entry = { key, channel: null, refs: 0, listeners: new Set() }
    entry = created
    entries.set(key, created)

    enqueue(async () => {
      const channel = await freshChannel(supabase, `list_presence_${listId}`, {
        config: { private: true, presence: { key: userId } }
      })
      // Todo mundo saiu enquanto o canal antigo fechava: não abre.
      if (created.refs === 0) {
        await supabase.removeChannel(channel)
        return
      }
      created.channel = channel

      channel.on("broadcast", { event: "nudge" }, (payload) => {
        created.listeners.forEach((l) => l.onNudge(payload.payload))
      })
      channel.on("presence", { event: "sync" }, () => {
        const state = channel.presenceState() as PresenceState
        created.listeners.forEach((l) => l.onState(state))
      })
      channel.subscribe((status) => {
        if (status === "SUBSCRIBED") created.listeners.forEach((l) => l.onJoined())
      })
    })
  }

  const current = entry
  current.refs += 1
  current.listeners.add(listeners)

  // Quem chega com o canal já ativo recebe o estado atual na hora.
  if (current.channel && current.channel.state === "joined") {
    listeners.onState(current.channel.presenceState() as PresenceState)
    listeners.onJoined()
  }

  let released = false
  return {
    track: (data) => {
      if (current.channel && current.channel.state === "joined") current.channel.track(data)
    },
    send: (event, payload) => {
      if (current.channel && current.channel.state === "joined") {
        current.channel.send({ type: "broadcast", event, payload })
      }
    },
    release: () => {
      if (released) return
      released = true
      current.listeners.delete(listeners)
      current.refs -= 1
      if (current.refs > 0) return
      if (entries.get(key) === current) entries.delete(key)
      enqueue(async () => {
        if (current.channel) await supabase.removeChannel(current.channel)
      })
    }
  }
}
