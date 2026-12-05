[English](architecture.md) | **Português**

# Arquitetura do GagaList

Este documento descreve como o GagaList é montado, com base no código deste repositório. Para o mapa de navegação do produto veja [product/BLUEPRINT.md](product/BLUEPRINT.md); para o painel admin, [admin/README.md](admin/README.md); para a skill Alexa, [ALEXA_SKILL_DOCUMENTATION.md](ALEXA_SKILL_DOCUMENTATION.md).

## 1. Contexto do sistema

```mermaid
flowchart TD
    subgraph Clientes
        PWA["PWA (cliente Next.js, React 19)"]
        SW["Service worker (next-pwa + worker/index.ts)"]
        ALEXA["Dispositivo Alexa"]
        MCPC["Cliente MCP (ex.: Claude)"]
    end

    subgraph Vercel["Next.js na Vercel"]
        MW["middleware.ts (renova sessão Supabase + protege rotas)"]
        API["Route handlers /api/*"]
        RSC["Páginas App Router /app, /admin"]
    end

    subgraph Supabase
        AUTH["Auth (magic link, senha)"]
        DB[("Postgres + RLS")]
        RT["Realtime (postgres_changes, presence, broadcast)"]
        ST["Storage (bucket avatars)"]
    end

    CF["Cloudflare Worker gagalist-mcp"]
    GEM["Google Gemini (texto, visão, áudio, Live)"]
    OAI["OpenAI gpt-4o-mini"]
    STRIPE["Stripe Checkout"]
    PUSH["Serviços de Web Push (VAPID)"]

    PWA --> MW --> RSC
    PWA -- "fetch via TanStack Query" --> API
    PWA -- "supabase-js (auth, chat, presença)" --> AUTH
    PWA --> RT
    PWA --> ST
    PWA -- "WebSocket com token efêmero" --> GEM
    ALEXA -- "requisição HTTPS assinada" --> API
    MCPC -- "Streamable HTTP + token gl_live" --> CF
    CF -- "service role + checagem de acesso no código" --> DB
    API -- "sessão do usuário (RLS)" --> DB
    API --> GEM
    API -- "fallback do agente, parsing da Alexa" --> OAI
    API --> STRIPE
    STRIPE -- "webhook checkout.session.completed" --> API
    API --> PUSH --> SW
```

**Pontos principais**
- Quase todo route handler cria um client Supabase atrelado à sessão de quem chamou (`lib/supabase/server.ts`), então o Row Level Security decide o que a requisição pode ler ou escrever. O client com service role só é usado onde o RLS não se aplica: webhook do Stripe, métricas do admin (depois do `requireAdmin()`) e o worker MCP (depois de resolver o token para um usuário e checar o acesso à lista no código).
- O navegador fala direto com o Supabase para auth, chat da lista, presença e radar; o CRUD de listas e itens passa por `/api/lists/*` e fica em cache no TanStack Query.
- Chamadas de IA sempre passam pelo servidor, que checa e debita os grãos, exceto o áudio do Gemini Live: o servidor gera um token efêmero de uso único e o navegador envia o áudio direto para o Gemini.

## 2. Principais fluxos de usuário

### 2.1 Criar uma lista a partir de foto ou áudio

```mermaid
flowchart TD
    A["Dashboard /app"] --> B["Toca em Nova Lista (bottom sheet)"]
    B --> C{"Modo de entrada"}
    C -- "Manual" --> M["Digita título e itens"]
    C -- "Foto" --> P["Câmera / arquivo -> base64"]
    C -- "Voz" --> V["Áudio via MediaRecorder"]
    P --> OCR["POST /api/ai/ocr"]
    V --> VO["POST /api/ai/voice"]
    OCR --> CHK{"Tem grãos suficientes?"}
    VO --> CHK
    CHK -- "Não (403)" --> CM["Modal de grãos -> /app/plans"]
    CHK -- "Sim" --> AI["Gemini extrai itens + título sugerido"]
    AI --> R["Revisa os itens extraídos"]
    M --> SAVE["POST /api/lists com initial_items"]
    R --> SAVE
    SAVE --> L["Detalhe da lista /app/lists/:id"]
```

### 2.2 Compartilhar uma lista e entrar nela

```mermaid
flowchart TD
    O["Dono abre o modal de compartilhar"] --> Q{"Como compartilhar"}
    Q -- "QR / link" --> T["Insere em list_invite_tokens (expira em 24h)"]
    T --> QR["Mostra QR / link /join/:token"]
    Q -- "E-mail" --> E["POST /api/lists/:id/collaborators"]
    E --> EX{"Usuário já existe?"}
    EX -- "Sim" --> ADD["Insere em list_collaborators"]
    EX -- "Não" --> PI["Insere em pending_invitations"]
    QR --> J["Convidado abre /join/:token"]
    J --> LG{"Está logado?"}
    LG -- "Não" --> SI["Login / cadastro na landing page"]
    SI --> J
    LG -- "Sim" --> RPC["rpc join_list_via_token"]
    RPC --> ADD
    PI --> SU["Convidado se cadastra depois"]
    SU --> TR["Trigger handle_referral_reward credita quem convidou"]
    ADD --> LIST["Lista compartilhada visível para os dois"]
```

### 2.3 Comprando juntos no mercado

```mermaid
flowchart TD
    L["Detalhe da lista"] --> CK["Marca / desmarca item (update otimista)"]
    CK --> API["PATCH /api/lists/:id/items/:itemId"]
    API --> POLL["Outros aparelhos refazem o fetch a cada 5s"]
    L --> CHAT["Chat da lista"]
    CHAT --> RT["Realtime postgres_changes em list_messages"]
    L --> MAP["Radar 'Cadê Tu?' /app/lists/:id/map"]
    MAP --> PR["Realtime presence: envia lat/lng"]
    MAP --> NUDGE["Envia cutucão"]
    NUDGE --> BC["Broadcast no canal user_inbox (app aberto)"]
    NUDGE --> WP["POST /api/push/nudge -> Web Push (app fechado)"]
```

### 2.4 Comprar grãos

```mermaid
flowchart TD
    A["/app/plans"] --> B["Escolhe pacote (Broto, Colheita, Fazenda)"]
    B --> C["POST /api/checkout"]
    C --> D["Sessão Stripe Checkout (BRL, metadata userId + grains)"]
    D --> E{"Pagamento"}
    E -- "Cancelado" --> F["/app/plans?canceled=true"]
    E -- "Pago" --> G["Webhook Stripe /api/webhooks/stripe"]
    G --> H["Verifica assinatura"]
    H --> I["Service role atualiza profiles.credits"]
    I --> J["Insere ai_usage_logs (custo negativo = recarga)"]
    E -- "Pago" --> K["/app/credits?success=true"]
```

## 3. Diagramas de sequência

### 3.1 Agente conversacional com tools e fallback de provedor

`app/api/ai/agent/route.ts` + `lib/agent/run-agent.ts` + `lib/agent/tools.ts`.

```mermaid
sequenceDiagram
    autonumber
    participant UI as AgentChat (navegador)
    participant API as POST /api/ai/agent
    participant DB as Supabase (RLS)
    participant GM as Gemini
    participant OA as OpenAI (fallback)

    UI->>API: messages[], listId
    API->>DB: auth.getUser, lê profiles.credits
    alt grãos insuficientes
        API-->>UI: 403 energia insuficiente
    end
    API->>DB: carrega as listas do usuário para o prompt
    loop até 8 etapas
        API->>GM: prompt de sistema + histórico neutro + schemas das tools
        alt Gemini falha ou volta vazio
            API->>OA: mesmo histórico convertido para mensagens OpenAI
            OA-->>API: texto e/ou tool_calls
        else Gemini ok
            GM-->>API: texto e/ou functionCalls
        end
        opt vieram tool calls
            API->>DB: executa escritas primeiro, depois leituras get_* (sessão do usuário)
            DB-->>API: resultados
        end
    end
    API->>DB: debita grãos, insere ai_usage_logs
    API-->>UI: reply, changedListIds, listsChanged
    UI->>UI: invalida caches do TanStack Query das listas alteradas
```

O histórico fica num formato `Step` neutro, então se o Gemini falhar no meio de um turno com várias tools, a OpenAI continua do mesmo ponto sem reexecutar escritas que já chegaram ao banco.

### 3.2 Sessão de voz ao vivo (Gemini Live)

`app/api/ai/agent/live/route.ts`, `lib/agent/live-token.ts`, `hooks/use-live-agent.ts`.

```mermaid
sequenceDiagram
    autonumber
    participant B as Navegador (use-live-agent)
    participant API as API Next.js
    participant GM as Gemini Live
    participant DB as Supabase (RLS)

    B->>API: POST /api/ai/agent/live
    API->>GM: authTokens.create (1 uso, modelo, prompt e tools travados)
    GM-->>API: token efêmero
    API->>DB: chargeCredits (primeiro minuto)
    API-->>B: token, model, maxMinutes
    B->>GM: live.connect(token) via WebSocket
    loop enquanto conversa
        B->>GM: áudio PCM 16 kHz do microfone
        GM-->>B: resposta em áudio + transcrições
        opt modelo chama uma tool (BLOCKING)
            GM-->>B: toolCall
            B->>API: POST /api/ai/agent/tools
            API->>DB: executeTool com a sessão do usuário
            API-->>B: result, changedListIds
            B->>GM: sendToolResponse
        end
    end
    loop a cada minuto
        B->>API: POST /api/ai/agent/live/minute
        alt grãos acabaram
            API-->>B: 403, o cliente encerra a sessão
        end
    end
```

### 3.3 Requisição da Alexa

`app/api/alexa/route.ts`, `lib/alexa/*`.

```mermaid
sequenceDiagram
    autonumber
    participant U as Usuário
    participant AX as Serviço Alexa
    participant API as POST /api/alexa
    participant OA as OpenAI gpt-4o-mini
    participant DB as Supabase (token do usuário, RLS)

    U->>AX: "coloca leite e ovos na lista do mercado"
    AX->>API: AgentIntent com slot Query + headers de assinatura + accessToken
    API->>API: verifica cadeia de certificados, assinatura, timestamp, skill ID
    alt conta não vinculada
        API-->>AX: card LinkAccount
    end
    API->>DB: carrega listas com Bearer accessToken
    API->>OA: interpreta a frase (saída estruturada com Zod)
    OA-->>API: action ADD_ITEM, items[], listName
    API->>DB: resolve a lista pelo nome, insere itens
    DB-->>API: linhas realmente gravadas
    API-->>AX: fala montada a partir do resultado real + dados de desfazer na sessão
    AX-->>U: confirmação falada
```

O vínculo de conta reaproveita sessões do Supabase como tokens OAuth: `/api/alexa/authorize` devolve um authorization code que é o refresh token do usuário cifrado com AES-256-GCM (chave derivada do `ALEXA_CLIENT_SECRET`), e `/api/alexa/token` troca ou renova esse código via `supabase.auth.refreshSession`.

## 4. Modelo de dados

Montado a partir de `supabase/schema.sql` e `supabase/migrations/*`. `profiles.id` referencia `auth.users.id`.

```mermaid
erDiagram
    PROFILES ||--o{ LISTS : "é dono"
    PROFILES ||--o{ LIST_COLLABORATORS : "participa"
    LISTS ||--o{ LIST_COLLABORATORS : "tem"
    LISTS ||--o{ ITEMS : "contém"
    LISTS ||--o{ LIST_MESSAGES : "tem chat"
    LISTS ||--o{ LIST_INVITE_TOKENS : "links de convite"
    LISTS ||--o{ PENDING_INVITATIONS : "convites por e-mail"
    PROFILES ||--o{ ITEMS : "adiciona / marca"
    PROFILES ||--o{ LIST_MESSAGES : "escreve"
    PROFILES ||--o{ RECIPES : "salva"
    PROFILES ||--o{ MY_PRODUCTS : "possui"
    PROFILES ||--o{ AI_USAGE_LOGS : "gasta / ganha"
    PROFILES ||--o{ API_TOKENS : "cria"

    PROFILES {
        uuid id PK
        text email
        text full_name
        text avatar_url
        text phone
        int credits
        bool is_admin
        jsonb push_subscription
        bool allow_notifications
        float last_lat
        float last_lng
        bool location_enabled
        timestamptz deleted_at
    }
    LISTS {
        uuid id PK
        uuid owner_id FK
        text title
        text description
        text icon
        int position
        timestamptz deleted_at
    }
    LIST_COLLABORATORS {
        uuid list_id PK
        uuid user_id PK
        text role "editor ou viewer"
    }
    ITEMS {
        uuid id PK
        uuid list_id FK
        uuid added_by FK
        text name
        numeric quantity
        text unit
        text category
        decimal price
        text notes
        bool is_purchased
        uuid checked_by FK
        timestamptz checked_at
        int position
    }
    LIST_MESSAGES {
        uuid id PK
        uuid list_id FK
        uuid user_id FK
        text content
    }
    LIST_INVITE_TOKENS {
        uuid id PK
        uuid list_id FK
        uuid created_by FK
        timestamptz expires_at
    }
    PENDING_INVITATIONS {
        uuid id PK
        uuid list_id FK
        text email
        uuid invited_by FK
    }
    RECIPES {
        uuid id PK
        uuid user_id FK
        text title
        jsonb ingredients
        jsonb instructions
        jsonb ai_metadata
    }
    MY_PRODUCTS {
        uuid id PK
        uuid user_id FK
        text name
        text brand
        text barcode
        numeric last_price
    }
    GLOBAL_PRODUCTS {
        uuid id PK
        text name
        text category
        text default_unit
    }
    AI_USAGE_LOGS {
        uuid id PK
        uuid user_id FK
        text feature
        int cost "negativo = recarga ou bônus"
        text model_used
    }
    API_TOKENS {
        uuid id PK
        uuid user_id FK
        text token_hash "SHA-256"
        text token_preview
        text name
        timestamptz last_used_at
    }
    SYSTEM_SETTINGS {
        text key PK
        jsonb value
    }
```

Funções do banco que valem conhecer: `is_list_owner` / `is_list_collaborator` / `check_collab` (helpers SECURITY DEFINER que evitam recursão nas policies de RLS), `join_list_via_token`, `handle_referral_reward` (trigger no insert de `profiles`), `permanently_delete_old_lists`, `calculate_distance`, `is_admin`.

## 5. Diagramas de estado

### 5.1 Ciclo de vida da lista (soft delete)

```mermaid
stateDiagram-v2
    [*] --> Ativa : criar
    Ativa --> Lixeira : excluir (preenche deleted_at)
    Lixeira --> Ativa : restaurar pelo endpoint de restore
    Lixeira --> Apagada : permanently_delete_old_lists após 30 dias
    Apagada --> [*]
```

### 5.2 Sessão de voz ao vivo (cliente)

```mermaid
stateDiagram-v2
    [*] --> Parada
    Parada --> Conectando : iniciar
    Conectando --> Ouvindo : token ok + WebSocket aberto
    Conectando --> Parada : 403 de grãos / erro
    Ouvindo --> ExecutandoTool : toolCall
    ExecutandoTool --> Ouvindo : sendToolResponse
    Ouvindo --> Parada : usuário encerra
    Ouvindo --> Parada : cobrança do minuto retorna 403
    Ouvindo --> Parada : limite de 10 minutos
    Ouvindo --> Parada : silêncio prolongado
```

## 6. Principais decisões técnicas e trade-offs

- **RLS como camada única de autorização.** Route handlers, as tools do agente (`lib/agent/tools.ts`) e o endpoint da Alexa usam um client Supabase com o JWT do usuário, então as regras de compartilhamento são escritas uma vez em SQL. Trade-off: as primeiras migrations mostram problemas de recursão nas policies (`fix_recursive_policies`, `final_recursion_fix` e uma migration `disable_rls_for_testing` revertida depois), resolvidos com funções helper SECURITY DEFINER.
- **Service role só atrás de uma checagem.** O worker MCP não carrega sessão do Supabase, então resolve um token `gl_live_` (guardado como hash) para um usuário e chama `assertListAccess` antes de cada operação em lista ou item. Isso duplica a regra do RLS em TypeScript, que precisa ficar em sincronia.
- **Gemini como provedor principal de IA, OpenAI como fallback.** OCR, voz, visão, receitas e sugestões migraram de OpenAI/Groq para o Gemini para usar um SDK e uma chave (comentários em cada rota). O loop do agente mantém um histórico neutro para poder trocar de provedor no meio da conversa. A Alexa continua com `gpt-4o-mini` por causa do limite de 8 segundos de resposta (comentário em `app/api/alexa/route.ts`).
- **Áudio enviado direto a um modelo multimodal.** `/api/ai/voice` envia a gravação ao Gemini, que transcreve e extrai os itens numa única chamada, sem uma etapa separada de Whisper. Mais simples e com menos idas e voltas, mas cada áudio consome tokens do modelo.
- **Tokens efêmeros para o Gemini Live.** O navegador envia o áudio direto ao Gemini sem ver a `GEMINI_API_KEY`; o token é de uso único e trava modelo, prompt e tools. As tools continuam rodando no servidor sob RLS, e a cobrança é por minuto via heartbeat do cliente, o que significa que um cliente modificado poderia parar de enviar o heartbeat (a sessão tem limite de 10 minutos).
- **Grãos checados e debitados no código da aplicação.** Cada rota de IA lê `profiles.credits`, chama o modelo e depois grava o novo saldo. Simples e rápido (custos vêm do env, sem consulta ao banco), mas é um read-then-write não atômico; chamadas concorrentes podem gastar além do saldo. Uma função Postgres com `credits = credits - cost` fecharia essa brecha.
- **Polling para itens, Realtime para chat e presença.** O `useItems` refaz o fetch a cada 5 segundos, enquanto o chat (`postgres_changes`) e o radar (presence/broadcast) usam Supabase Realtime. Polling é previsível e aguenta conexões móveis instáveis, ao custo de latência e requisições extras.
- **UI otimista com rollback.** Mutations de listas e itens atualizam o cache do TanStack Query no `onMutate` e restauram o snapshot em caso de erro, o que deixa a marcação de itens instantânea no mercado.
- **Webhook do Stripe como fonte da verdade dos pagamentos.** Os grãos só entram após um `checkout.session.completed` assinado. O handler ainda não deduplica por ID do evento, então um webhook reenviado poderia creditar duas vezes.
- **Custos e preços em variáveis de ambiente.** `services/settings.service.ts` lê custos e preços dos planos do env com valores padrão; existe uma tabela `system_settings`, mas as rotas de IA não a leem. A decisão em aberto está documentada em [admin/README.md](admin/README.md).
- **PWA somente escuro.** O tema é forçado escuro desde o primeiro render (`app/layout.tsx`) para evitar flash de tema e manter uma única linguagem visual; veja [design-system.pt-BR.md](design-system.pt-BR.md).
