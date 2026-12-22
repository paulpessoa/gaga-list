import { NextResponse } from "next/server"
import { GoogleGenerativeAI } from "@google/generative-ai"
import { createClient } from "@/lib/supabase/server"
import { SettingsService } from "@/services/settings.service"
import { holdCredits } from "@/lib/agent/server"
import { getGeminiApiKey, parseGeminiImage, GEMINI_MODEL } from "@/lib/ai-utils"

/**
 * Extrai itens de uma foto de lista de compras via OCR usando Gemini 2.0 Flash.
 *
 * PORQUÊ: O Gemini 2.0 Flash suporta visão computacional nativa, eliminando
 * a dependência do OpenAI GPT-4o-mini. Mesma API key, menor custo operacional.
 */
export async function POST(request: Request) {
  let hold: Awaited<ReturnType<typeof holdCredits>> = null
  try {
    const supabase = await createClient()
    const {
      data: { user }
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 })
    }

    // 1. Verificar Custos (Síncrono para velocidade)
    const costs = SettingsService.getAICosts()
    const requiredCredits = costs.cost_ocr

    // 2. Verificar Créditos (Grãos)
    const { data: profile } = await supabase
      .from("profiles")
      .select("credits")
      .eq("id", user.id)
      .single()
    if (!profile || (profile.credits ?? 0) < requiredCredits) {
      return NextResponse.json(
        {
          error: `Energia insuficiente. Você precisa de ${requiredCredits} grãos para escanear fotos.`
        },
        { status: 403 }
      )
    }

    const apiKey = getGeminiApiKey()
    if (!apiKey) {
      return NextResponse.json(
        { error: "Configuração de IA ausente. Defina GEMINI_API_KEY nas variáveis de ambiente." },
        { status: 500 }
      )
    }

    const { image } = await request.json()

    if (!image) {
      return NextResponse.json(
        { error: "Nenhuma imagem enviada" },
        { status: 400 }
      )
    }

    const { data: base64Data, mimeType } = parseGeminiImage(image)

    const genAI = new GoogleGenerativeAI(apiKey)
    const model = genAI.getGenerativeModel({ model: GEMINI_MODEL })

    // Reserva os grãos antes de chamar a IA (devolvidos no finally se falhar).
    hold = await holdCredits(supabase as any, user.id, requiredCredits)
    if (!hold) {
      return NextResponse.json(
        { error: `Energia insuficiente. Você precisa de ${requiredCredits} grão(s).` },
        { status: 403 }
      )
    }

    const result = await model.generateContent([
      {
        text: `Você é um especialista em extração de dados (OCR). Leia esta imagem de lista de compras e transforme em dados estruturados.
Retorne estritamente um objeto JSON com as chaves:
- "items": array de objetos com "name", "quantity", "category"
- "suggested_title": string curta baseada no contexto da lista (ex: "Compras de Domingo")
Não inclua explicações ou markdown. Retorne APENAS o JSON puro.`
      },
      {
        inlineData: {
          mimeType,
          data: base64Data
        }
      }
    ])

    const content = result.response.text().replace(/```json|```/g, "").trim()
    const parsed = JSON.parse(content)
    const items = parsed.items || []
    const suggested_title = parsed.suggested_title || "Lista via Foto"

    await hold.commit("ocr", GEMINI_MODEL)

    return NextResponse.json({ items, suggested_title })
  } catch (error: any) {
    console.error("OCR ERROR:", error)
    return NextResponse.json(
      { error: "Erro ao extrair lista da foto", details: error.message },
      { status: 500 }
    )
  } finally {
    await hold?.release()
  }
}
