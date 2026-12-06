// lib/agent/server.ts
import type { SupabaseClient } from "@supabase/supabase-js"
import type { PromptList } from "./prompt"

/** Listas do usuário para o contexto do prompt (RLS já inclui as compartilhadas). */
export async function loadPromptLists(supabase: SupabaseClient<any>, userId: string): Promise<PromptList[]> {
  const { data } = await supabase
    .from("lists")
    .select("id, title, owner_id")
    .is("deleted_at", null)
    .order("updated_at", { ascending: false })
  return (data || []).map((l: any) => ({ id: l.id, title: l.title, shared: l.owner_id !== userId }))
}

/**
 * Debita grãos e registra o uso, no mesmo padrão das rotas de IA.
 * Retorna false (sem debitar) quando o saldo não cobre o custo.
 *
 * O débito é um compare-and-set: o UPDATE só vale se o saldo ainda for o que foi lido.
 * Assim duas chamadas simultâneas não gastam o mesmo saldo (uma delas relê e tenta de novo).
 * Não é uma transação com o log de uso: se o insert do log falhar, o débito já valeu.
 */
export async function chargeCredits(
  supabase: SupabaseClient<any>,
  userId: string,
  cost: number,
  feature: string,
  model: string
): Promise<boolean> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data: profile } = await supabase.from("profiles").select("credits").eq("id", userId).single()
    if (!profile) return false
    const current = profile.credits ?? 0
    if (current < cost) return false

    let update = supabase.from("profiles").update({ credits: current - cost }).eq("id", userId)
    update = profile.credits === null ? update.is("credits", null) : update.eq("credits", current)
    const { data: updated, error } = await update.select("id")
    if (error) return false
    if (!updated?.length) continue // saldo mudou entre a leitura e o débito

    await supabase.from("ai_usage_logs").insert({ user_id: userId, feature, cost, model_used: model })
    return true
  }
  return false
}
