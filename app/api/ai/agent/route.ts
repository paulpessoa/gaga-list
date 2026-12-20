import { NextResponse } from "next/server"
import { z } from "zod"
import type { SupabaseClient } from "@supabase/supabase-js"
import { createClient } from "@/lib/supabase/server"
import { SettingsService } from "@/services/settings.service"
import { getAvailableProviders, runAgent } from "@/lib/agent/run-agent"
import type { ToolContext } from "@/lib/agent/tools"
import { buildAgentSystemPrompt } from "@/lib/agent/prompt"
import { chargeCredits, loadPromptLists } from "@/lib/agent/server"

export const runtime = "nodejs"
export const maxDuration = 60

const MAX_TURNS = 20

const BodySchema = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().trim().min(1).max(2000) }))
    .min(1)
    .refine((m) => m[m.length - 1].role === "user", "A última mensagem deve ser do usuário"),
  listId: z.string().nullish()
})

/**
 * Agente conversacional que conversa e manipula listas e itens via tools.
 * Gemini é o provedor principal; OpenAI entra como fallback (ver lib/agent/run-agent.ts).
 */
export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const {
      data: { user }
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 })
    }

    const parsed = BodySchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json({ error: "Mensagem inválida" }, { status: 400 })
    }
    const { messages, listId } = parsed.data

    // 1. Verificar Custos (Síncrono para velocidade)
    const requiredCredits = SettingsService.getAICosts().cost_agent

    // 2. Verificar Créditos (Grãos)
    const { data: profile } = await supabase
      .from("profiles")
      .select("credits")
      .eq("id", user.id)
      .single()
    if (!profile || (profile.credits ?? 0) < requiredCredits) {
      return NextResponse.json(
        { error: `Energia insuficiente. Você precisa de ${requiredCredits} grão(s) para falar com a assistente.` },
        { status: 403 }
      )
    }

    const providers = getAvailableProviders()
    if (!providers.length) {
      return NextResponse.json(
        { error: "Configuração de IA ausente. Defina GEMINI_API_KEY ou OPENAI_API_KEY nas variáveis de ambiente." },
        { status: 500 }
      )
    }

    const db = supabase as unknown as SupabaseClient<any>

    // Débito atômico ANTES de rodar: o agente altera listas, então não dá para
    // entregar ou descartar o resultado depois. Duas chamadas simultâneas não
    // gastam o mesmo saldo.
    if (!(await chargeCredits(db, user.id, requiredCredits, "agent", "agent"))) {
      return NextResponse.json(
        { error: `Energia insuficiente. Você precisa de ${requiredCredits} grão(s) para falar com a assistente.` },
        { status: 403 }
      )
    }

    const lists = await loadPromptLists(db, user.id)
    const currentList = lists.find((l) => l.id === listId) || null

    const ctx: ToolContext = {
      supabase: db,
      userId: user.id,
      changedListIds: new Set(),
      listsChanged: { value: false }
    }

    const { reply, provider } = await runAgent({
      system: buildAgentSystemPrompt(lists, currentList),
      history: messages.slice(-MAX_TURNS),
      ctx,
      providers
    })

    return NextResponse.json({
      reply,
      provider,
      changedListIds: [...ctx.changedListIds],
      listsChanged: ctx.listsChanged.value
    })
  } catch (error: any) {
    console.error("AGENT ERROR:", error)
    return NextResponse.json(
      { error: "A assistente está indisponível no momento. Tente de novo em instantes.", details: error.message },
      { status: 500 }
    )
  }
}
