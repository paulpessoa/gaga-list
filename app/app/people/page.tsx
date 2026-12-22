"use client"

import { useUser } from "@/hooks/use-user"
import { createClient } from "@/lib/supabase/client"
import { useState, useEffect } from "react"
import {
  Users,
  UserPlus,
  Search,
  ChevronRight,
  Clock,
  Check,
  X,
  Loader2,
  Mail,
  Zap,
  Plus
} from "lucide-react"
import Link from "next/link"
import { useHaptic } from "@/hooks/use-haptic"
import Image from "next/image"
import { SelectListDrawer } from "@/components/lists/select-list-drawer"

export default function PeoplePage() {
  const { data: user, isLoading: userLoading } = useUser()
  const { trigger } = useHaptic()
  const supabase = createClient()

  const [searchQuery, setSearchQuery] = useState("")
  const [friends, setFriends] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)

  // Estados de Interação
  const [selectedFriend, setSelectedFriend] = useState<any>(null)
  const [isSelectDrawerOpen, setIsSelectDrawerOpen] = useState(false)

  const fetchFriends = async () => {
    if (!user) return
    setIsLoading(true)
    const { data, error } = await supabase
      .from("list_collaborators")
      .select(
        `
        user_id,
        profiles:user_id (id, full_name, avatar_url, email)
      `
      )
      .not("user_id", "eq", user.id)

    if (!error && data) {
      const uniqueFriends = Array.from(new Set(data.map((d) => d.profiles?.id)))
        .map((id) => data.find((d) => d.profiles?.id === id)?.profiles)
        .filter(Boolean)
      setFriends(uniqueFriends)
    }
    setIsLoading(false)
  }

  useEffect(() => {
    fetchFriends()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, supabase])

  // Não há envio de e-mail aqui: a pessoa compartilha o link ela mesma.
  // Convite com e-mail e bônus existe dentro de cada lista (Compartilhar).
  const handleShareApp = async () => {
    trigger("medium")
    const url = window.location.origin
    try {
      if (navigator.share) {
        await navigator.share({ title: "GagaList", text: "Vamos fazer as compras juntos no GagaList", url })
      } else {
        await navigator.clipboard.writeText(url)
        alert("Link copiado. Envie para quem você quiser convidar.")
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") alert(`Copie o link e envie: ${url}`)
    }
  }

  const handleAddToSelectedList = async (listId: string) => {
    if (!selectedFriend) return
    trigger("success")
    try {
      const { error } = await supabase.from("list_collaborators").insert({
        list_id: listId,
        user_id: selectedFriend.id,
        role: "editor"
      })

      if (error) {
        if (error.code === "23505") alert("Esta pessoa já está nesta lista.")
        else throw error
      } else {
        alert(
          `${selectedFriend.full_name || selectedFriend.email} foi adicionado à lista!`
        )
      }
    } catch (err) {
      alert("Erro ao adicionar colaborador.")
    } finally {
      setIsSelectDrawerOpen(false)
      setSelectedFriend(null)
    }
  }

  const filteredFriends = friends.filter(
    (f) =>
      f.full_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      f.email?.toLowerCase().includes(searchQuery.toLowerCase())
  )

  if (userLoading)
    return (
      <div className="min-h-screen flex items-center justify-center bg-white dark:bg-[#131313]">
        <Loader2 className="w-8 h-8 animate-spin text-[#53E076]" />
      </div>
    )

  return (
    <main className="min-h-screen p-5 md:p-10 max-w-4xl mx-auto flex flex-col gap-8 pb-32 bg-[#131313]">
      <header className="flex flex-col gap-1">
        <h1 className="text-3xl font-black tracking-tight text-[#e5e2e1] leading-tight">
          Pessoas
        </h1>
        <p className="text-sm text-zinc-500 font-medium">
          Gerencie seus contatos e parcerias de compras
        </p>
      </header>

      {/* Convite Viral (Referral) */}
      <section className="p-8 rounded-[2.5rem] bg-[#1c1b1b] border-2 border-[#53E076]/10 flex flex-col gap-6 relative overflow-hidden shadow-xl">
        <div className="absolute top-0 right-0 -mr-4 -mt-4 opacity-5">
          <Zap className="w-32 h-32 text-[#53E076]" />
        </div>
        <div className="relative z-10">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-2xl bg-[#1DB954] text-white flex items-center justify-center shadow-lg">
              <UserPlus className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-black text-[#e5e2e1] uppercase tracking-tight">
              Convidar Amigos
            </h2>
          </div>
          <p className="text-sm text-zinc-500 font-medium mb-6 leading-relaxed">
            Mande o link do app para quem faz compras com você. Para convidar
            direto para uma lista, abra a lista e toque em compartilhar.
          </p>
          <button
            type="button"
            onClick={handleShareApp}
            className="w-full sm:w-auto px-8 py-4 bg-[#1DB954] text-white rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-xl shadow-[#53E076]/20 active:scale-95 transition-all"
          >
            Compartilhar o app
          </button>
        </div>
      </section>

      {/* Busca e Lista */}
      <div className="space-y-6">
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-zinc-600" />
          <input
            type="text"
            placeholder="Buscar nos seus contatos..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-[#1c1b1b] border border-[#3d4a3d]/40 rounded-[1.5rem] py-4 pl-12 pr-6 text-sm font-bold text-[#e5e2e1] focus:ring-2 focus:ring-[#53E076] outline-none shadow-inner"
          />
        </div>

        <section className="space-y-4">
          <div className="flex items-center gap-2 ml-1">
            <Users className="w-3.5 h-3.5 text-zinc-600" />
            <h2 className="text-[10px] font-black uppercase tracking-[0.2em] text-zinc-600">
              Seus Contatos ({filteredFriends.length})
            </h2>
          </div>

          {isLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-20 bg-[#1c1b1b] rounded-[1.5rem] animate-pulse"
                />
              ))}
            </div>
          ) : filteredFriends.length === 0 ? (
            <div className="py-20 text-center space-y-4 bg-[#1c1b1b]/20 rounded-[3rem] border-2 border-dashed border-[#3d4a3d]/60">
              <Users className="w-10 h-10 text-zinc-800 mx-auto" />
              <p className="text-zinc-500 text-sm font-medium">
                Nenhum contato encontrado.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {filteredFriends.map((friend) => (
                <div
                  key={friend.id}
                  className="p-4 px-5 rounded-[2rem] flex items-center justify-between bg-[#1c1b1b]/60 border border-[#3d4a3d]/30 hover:border-[#53E076]/20 transition-all group shadow-sm"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl border-2 border-[#131313] overflow-hidden bg-[#201f1f] relative shadow-sm">
                      <Image
                        src={
                          friend.avatar_url ||
                          `https://ui-avatars.com/api/?name=${encodeURIComponent(friend.full_name || friend.email)}&background=6366f1&color=fff`
                        }
                        fill
                        className="object-cover"
                        alt="Avatar"
                      />
                    </div>
                    <div className="flex flex-col">
                      <span className="text-sm font-black text-[#e5e2e1]">
                        {friend.full_name || "Usuário Anon"}
                      </span>
                      <span className="text-[10px] text-zinc-500 font-bold tracking-tight">
                        {friend.email}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        setSelectedFriend(friend)
                        setIsSelectDrawerOpen(true)
                        trigger("medium")
                      }}
                      className="px-4 py-2.5 rounded-xl bg-[#201f1f] border border-[#3d4a3d]/60 text-[#e5e2e1] font-black text-[9px] uppercase tracking-widest active:scale-95 transition-all shadow-lg hover:bg-[#201f1f]/80"
                    >
                      Add Lista
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <SelectListDrawer
        isOpen={isSelectDrawerOpen}
        onClose={() => setIsSelectDrawerOpen(false)}
        onSelect={handleAddToSelectedList}
        friendName={selectedFriend?.full_name || selectedFriend?.email || ""}
      />

      <footer className="mt-10 pt-10 border-t border-[#3d4a3d]/40 text-center">
        <p className="text-[8px] text-zinc-800 font-bold uppercase tracking-tighter">
          Conexão é a chave para a harmonia nas compras
        </p>
      </footer>
    </main>
  )
}

