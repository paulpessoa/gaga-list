import { NextResponse } from "next/server"
import { GoogleGenerativeAI } from "@google/generative-ai"
import { createClient } from "@/lib/supabase/server"
import { SettingsService } from "@/services/settings.service"
import { holdCredits } from "@/lib/agent/server"
import { getGeminiApiKey, GEMINI_MODEL } from "@/lib/ai-utils"

/**
 * Gera receitas gourmet utilizando a IA do Gemini com base em uma lista de ingredientes ou um item específico.
 *
 * PORQUÊ: Esta implementação centraliza a lógica de geração de conteúdo culinário no servidor para proteger
 * a API Key e gerenciar o sistema de créditos (Grãos) de forma segura, garantindo que apenas usuários
 * autenticados com saldo positivo possam utilizar o serviço.
 *
 * @param {Request} request - O objeto da requisição contendo os itens e o tipo de geração.
 * @returns {Promise<NextResponse>} - Resposta JSON com as receitas geradas ou erro.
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
    const requiredCredits = costs.cost_recipe

    // 2. Verificar Créditos (Grãos)
    const { data: profile } = await supabase
      .from("profiles")
      .select("credits")
      .eq("id", user.id)
      .single()
    if (!profile || (profile.credits ?? 0) < requiredCredits) {
      return NextResponse.json(
        {
          error: `Energia insuficiente. Você precisa de ${requiredCredits} grãos.`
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

    const genAI = new GoogleGenerativeAI(apiKey)
    const model = genAI.getGenerativeModel({ model: GEMINI_MODEL })

    const { items, type } = await request.json()

    if (!items || items.length === 0) {
      return NextResponse.json(
        { error: "Nenhum ingrediente fornecido" },
        { status: 400 }
      )
    }

    const prompt =
      type === "from_list" || type === "from_products" || type === "custom"
        ? `Você é um Chef de Cozinha Realista e Rigoroso. 
         Sua tarefa é sugerir 3 receitas REAIS e SEGURAS.
         
         CONTEXTO: ${type === "custom" ? `O usuário quer ideias para: "${items[0]}"` : `Usar EXCLUSIVAMENTE os itens: ${items.join(", ")}`}.
         
         PROTOCOLO DE SEGURANÇA:
         1. Se houver itens não comestíveis, ignore-os. Se não sobrar nada real, retorne um erro no JSON.
         2. As receitas devem ser baseadas em pratos reais.
         
         Retorne estritamente um JSON com a chave "recipes" contendo um array de 3 objetos. 
         Cada objeto deve ter: 
         "title", 
         "description", 
         "prep_time", 
         "difficulty", 
         "ingredients" (array de {name, quantity}), 
         "instructions" (array de strings).`
        : `Sugira uma receita detalhada para: "${items[0]}". (Resto do protocolo de segurança mantido)...`

    // Reserva os grãos antes de chamar a IA (devolvidos no finally se falhar).
    hold = await holdCredits(supabase as any, user.id, requiredCredits)
    if (!hold) {
      return NextResponse.json(
        { error: `Energia insuficiente. Você precisa de ${requiredCredits} grão(s).` },
        { status: 403 }
      )
    }

    console.log("Gerando conteúdo com Gemini...")
    const result = await model.generateContent(prompt)
    const response = await result.response
    const text = response.text()
    console.log("Resposta bruta Gemini:", text)

    // Limpar markdown se a IA retornar
    const cleanedText = text.replace(/```json|```/g, "").trim()
    const parsedData = JSON.parse(cleanedText)

    if (parsedData.error || (!parsedData.recipes && !parsedData.title)) {
      // Se a IA retornar erro de segurança ou não gerar receitas
      return NextResponse.json(
        {
          error:
            parsedData.error ||
            "A IA identificou itens não comestíveis. Por favor, use ingredientes culinários.",
          recipes: []
        },
        { status: 200 }
      ) // Status 200 para o front tratar a mensagem
    }

    await hold.commit("recipe", GEMINI_MODEL)

    return NextResponse.json(parsedData)
  } catch (error: any) {
    console.error("BLABLA #2 RECIPE ERROR:", error)
    return NextResponse.json(
      {
        error: "Erro ao gerar sugestões culinárias com Gemini",
        details: error.message
      },
      { status: 500 }
    )
  } finally {
    await hold?.release()
  }
}
