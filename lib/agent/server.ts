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
  if (!(await debitCredits(supabase, userId, cost))) return false
  await supabase.from("ai_usage_logs").insert({ user_id: userId, feature, cost, model_used: model })
  return true
}

/** Compare-and-set do saldo, sem registrar uso. */
async function debitCredits(supabase: SupabaseClient<any>, userId: string, cost: number): Promise<boolean> {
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

    return true
  }
  return false
}

/**
 * Reserva os grãos ANTES de chamar a IA, para que pedidos simultâneos com pouco saldo
 * não gerem custo sem pagamento. Use commit() quando entregar o resultado e release()
 * no finally: se não houve commit, o valor volta para o usuário.
 */
export async function holdCredits(supabase: SupabaseClient<any>, userId: string, cost: number) {
  if (!(await debitCredits(supabase, userId, cost))) return null
  let settled = false
  return {
    async commit(feature: string, model: string) {
      settled = true
      await supabase.from("ai_usage_logs").insert({ user_id: userId, feature, cost, model_used: model })
    },
    async release() {
      if (settled) return
      settled = true
      await refundCredits(userId, cost)
    }
  }
}

/** Só o servidor (service_role) pode aumentar o saldo. */
async function refundCredits(userId: string, cost: number) {
  const { supabaseServerClient } = await import("@/lib/supabase/server")
  const admin = supabaseServerClient as unknown as SupabaseClient<any>
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data: profile } = await admin.from("profiles").select("credits").eq("id", userId).single()
    if (!profile) break
    const current = profile.credits ?? 0
    const { data: updated, error } = await admin
      .from("profiles")
      .update({ credits: current + cost })
      .eq("id", userId)
      .eq("credits", current)
      .select("id")
    if (error) break
    if (updated?.length) return
  }
  console.error("REFUND ERROR: não foi possível devolver os grãos", { userId, cost })
}
