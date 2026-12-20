"use client"

import { useEffect, useState, useRef } from "react"
import { createClient } from "@/lib/supabase/client"
import { sendBroadcast } from "@/lib/realtime/channels"
import { acquirePresence, type PresenceHandle } from "@/lib/realtime/shared-presence"
import { useHaptic } from "./use-haptic"

export interface PresenceUser {
  user_id: string
  full_name: string
  avatar_url: string | null
  phone?: string | null
  lat: number | null
  lng: number | null
  last_seen: string
  distance?: number // em metros
  bearing?: number | null // em graus (0-360)
}

/**
 * `enabled` permite montar o hook sem custo (ex.: modal fechado): sem ele não entra no
 * canal da lista nem liga o GPS de alta precisão.
 */
export function usePresence(
  listId: string,
  currentUser: any,
  listTitle?: string,
  enabled = true
) {
  const [onlineUsers, setOnlineUsers] = useState<Record<string, PresenceUser>>(
    {}
  )
  const [myLocation, setMyLocation] = useState<{
    lat: number
    lng: number
  } | null>(null)
  const [lastNudge, setLastNudge] = useState<{
    senderName: string
    time: number
  } | null>(null)
  const supabase = createClient()
  const { trigger } = useHaptic()
  const handleRef = useRef<PresenceHandle | null>(null)
  const [userProfile, setUserProfile] = useState<any>(null)

  // Os ouvintes do canal vivem mais que um render: leem sempre o valor mais novo por aqui.
  const latest = useRef({ userProfile, myLocation, currentUser, trigger })
  latest.current = { userProfile, myLocation, currentUser, trigger }

  const buildTrackData = () => {
    const { userProfile, myLocation, currentUser } = latest.current
    return {
      full_name: userProfile?.full_name || currentUser?.user_metadata?.full_name || "Usuário",
      avatar_url: userProfile?.avatar_url || currentUser?.user_metadata?.avatar_url || null,
      phone: userProfile?.phone || null,
      lat: myLocation?.lat || null,
      lng: myLocation?.lng || null,
      online_at: new Date().toISOString()
    }
  }

  useEffect(() => {
    if (!currentUser) return
    supabase
      .from("profiles")
      .select(
        "allow_notifications, push_subscription, full_name, avatar_url, phone"
      )
      .eq("id", currentUser.id)
      .maybeSingle()
      .then(({ data }) => setUserProfile(data))
  }, [currentUser, supabase])

  // 1. Entrar no canal da lista. O canal é compartilhado entre os componentes que usam
  // a mesma lista (ver lib/realtime/shared-presence.ts), então só abre uma vez.
  useEffect(() => {
    if (!listId || !currentUser || !enabled) return

    const handle = acquirePresence(supabase, listId, currentUser.id, {
      onNudge: ({ targetId, senderName }) => {
        const { currentUser: me, userProfile: profile, trigger: haptic } = latest.current
        if (targetId !== me?.id) return
        if (profile?.allow_notifications === false) return
        if ("vibrate" in navigator) navigator.vibrate([200, 100, 200])
        haptic("heavy")
        setLastNudge({ senderName, time: Date.now() })
        setTimeout(() => setLastNudge(null), 5000)
      },
      onState: (state) => {
        const formatted: Record<string, PresenceUser> = {}

        Object.keys(state).forEach((key) => {
          const sessions = state[key] as any[]
          if (!sessions?.length) return

          const bestSession = sessions.reduce((prev, curr) => {
            if (curr.lat && !prev.lat) return curr
            if (curr.online_at > prev.online_at) return curr
            return prev
          }, sessions[0])

          formatted[key] = {
            user_id: key,
            full_name: bestSession.full_name || "Usuário",
            avatar_url: bestSession.avatar_url,
            phone: bestSession.phone,
            lat: bestSession.lat,
            lng: bestSession.lng,
            last_seen: bestSession.online_at || new Date().toISOString()
          }
        })
        setOnlineUsers(formatted)
      },
      onJoined: () => handleRef.current?.track(buildTrackData())
    })

    handleRef.current = handle
    return () => {
      handle.release()
      if (handleRef.current === handle) handleRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listId, currentUser?.id, supabase, enabled]) // listId, ID do usuário e se está ativo

  // 2. Sincronizar dados de Tracking (Perfil e Localização) sem re-conectar
  useEffect(() => {
    handleRef.current?.track(buildTrackData())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userProfile, myLocation, currentUser])

  // 3. Monitorar Geolocalização separadamente
  useEffect(() => {
    if (!enabled) return
    let watchId: number
    if ("geolocation" in navigator) {
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          setMyLocation({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude
          })
        },
        (err) => console.error("Erro GPS:", err),
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      )
    }
    return () => {
      if (watchId) navigator.geolocation.clearWatch(watchId)
    }
  }, [enabled])

  const sendNudge = async (targetId: string) => {
    if (!handleRef.current) return

    const senderName =
      userProfile?.full_name ||
      currentUser.user_metadata?.full_name ||
      "Alguém"

    // 1. Sinal Imediato (Realtime - App Aberto)
    handleRef.current.send("nudge", { targetId, senderName })

    // 2. Sinal em Background (Push Notification - App Fechado)
    try {
      fetch("/api/push/nudge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetUserId: targetId, senderName, listId })
      })
    } catch (err) {
      console.error("Erro ao disparar push nudge:", err)
    }

    // 3. Inbox Pessoal
    sendBroadcast(supabase, `user_inbox_${targetId}`, "nudge", {
      targetId,
      senderName,
      listId,
      listTitle: listTitle || "uma lista"
    }).catch((err) => console.error("[presence] falha ao enviar o aviso", err))

    trigger("light")
  }

  return { onlineUsers, myLocation, sendNudge, lastNudge }
}
