**English** | [Português](architecture.pt-BR.md)

# GagaList architecture

This document describes how GagaList is put together, based on the code in this repository. For the product navigation map see [product/BLUEPRINT.md](product/BLUEPRINT.md); for the admin panel see [admin/README.md](admin/README.md); for the Alexa skill see [ALEXA_SKILL_DOCUMENTATION.md](ALEXA_SKILL_DOCUMENTATION.md).

## 1. System context

```mermaid
flowchart TD
    subgraph Clients
        PWA["PWA (Next.js client, React 19)"]
        SW["Service worker (next-pwa + worker/index.ts)"]
        ALEXA["Alexa device"]
        MCPC["MCP client (e.g. Claude)"]
    end

    subgraph Vercel["Next.js on Vercel"]
        MW["middleware.ts (Supabase session refresh + route guard)"]
        API["Route handlers /api/*"]
        RSC["App Router pages /app, /admin"]
    end

    subgraph Supabase
        AUTH["Auth (magic link, password)"]
        DB[("Postgres + RLS")]
        RT["Realtime (postgres_changes, presence, broadcast)"]
        ST["Storage (avatars bucket)"]
    end

    CF["Cloudflare Worker gagalist-mcp"]
    GEM["Google Gemini (text, vision, audio, Live)"]
    OAI["OpenAI gpt-4o-mini"]
    STRIPE["Stripe Checkout"]
    PUSH["Web Push services (VAPID)"]

    PWA --> MW --> RSC
    PWA -- "fetch via TanStack Query" --> API
    PWA -- "supabase-js (auth, chat, presence)" --> AUTH
    PWA --> RT
    PWA --> ST
    PWA -- "WebSocket with ephemeral token" --> GEM
    ALEXA -- "signed HTTPS request" --> API
    MCPC -- "Streamable HTTP + gl_live token" --> CF
    CF -- "service role + app-level access checks" --> DB
    API -- "user session (RLS)" --> DB
    API --> GEM
    API -- "agent fallback, Alexa parsing" --> OAI
    API --> STRIPE
    STRIPE -- "checkout.session.completed webhook" --> API
    API --> PUSH --> SW
```

**Key points**
- Almost every route handler creates a Supabase client bound to the caller's session (`lib/supabase/server.ts`), so Row Level Security decides what the request can read or write. The service-role client is used only where RLS cannot apply: the Stripe webhook, admin metrics (after `requireAdmin()`), and the MCP worker (after resolving the token to a user and checking list access in code).
- The browser talks to Supabase directly for auth, the list chat, presence and the radar; list and item CRUD goes through `/api/lists/*` and is cached with TanStack Query.
- AI calls always go through the server, which checks and debits credits, except Gemini Live audio: the server mints a single-use ephemeral token and the browser streams audio straight to Gemini.

## 2. Main user flows

### 2.1 Create a list from a photo or voice note

```mermaid
flowchart TD
    A["Dashboard /app"] --> B["Tap New List (bottom sheet)"]
    B --> C{"Input mode"}
    C -- "Manual" --> M["Type title and items"]
    C -- "Photo" --> P["Camera / file -> base64"]
    C -- "Voice" --> V["MediaRecorder audio"]
    P --> OCR["POST /api/ai/ocr"]
    V --> VO["POST /api/ai/voice"]
    OCR --> CHK{"Enough credits?"}
    VO --> CHK
    CHK -- "No (403)" --> CM["Credit modal -> /app/plans"]
    CHK -- "Yes" --> AI["Gemini extracts items + suggested title"]
    AI --> R["Review extracted items"]
    M --> SAVE["POST /api/lists with initial_items"]
    R --> SAVE
    SAVE --> L["List detail /app/lists/:id"]
```

### 2.2 Share a list and join it

```mermaid
flowchart TD
    O["Owner opens Share modal"] --> Q{"How to share"}
    Q -- "QR / link" --> T["Insert row in list_invite_tokens (expires in 24h)"]
    T --> QR["Show QR / link /join/:token"]
    Q -- "E-mail" --> E["POST /api/lists/:id/collaborators"]
    E --> EX{"User already exists?"}
    EX -- "Yes" --> ADD["Insert list_collaborators"]
    EX -- "No" --> PI["Insert pending_invitations"]
    QR --> J["Guest opens /join/:token"]
    J --> LG{"Signed in?"}
    LG -- "No" --> SI["Landing page sign-in / sign-up"]
    SI --> J
    LG -- "Yes" --> RPC["rpc join_list_via_token"]
    RPC --> ADD
    PI --> SU["Guest signs up later"]
    SU --> TR["Trigger handle_referral_reward credits the inviter"]
    ADD --> LIST["Shared list visible to both"]
```

### 2.3 Shopping together in the store

```mermaid
flowchart TD
    L["List detail"] --> CK["Check / uncheck item (optimistic update)"]
    CK --> API["PATCH /api/lists/:id/items/:itemId"]
    API --> POLL["Other devices refetch items every 5s"]
    L --> CHAT["List chat"]
    CHAT --> RT["Realtime postgres_changes on list_messages"]
    L --> MAP["Radar 'Cadê Tu?' /app/lists/:id/map"]
    MAP --> PR["Realtime presence: track lat/lng"]
    MAP --> NUDGE["Send nudge"]
    NUDGE --> BC["Broadcast to user_inbox channel (app open)"]
    NUDGE --> WP["POST /api/push/nudge -> Web Push (app closed)"]
```

### 2.4 Buy credits ("grãos")

```mermaid
flowchart TD
    A["/app/plans"] --> B["Choose pack (Broto, Colheita, Fazenda)"]
    B --> C["POST /api/checkout"]
    C --> D["Stripe Checkout session (BRL, metadata userId + grains)"]
    D --> E{"Payment"}
    E -- "Cancelled" --> F["/app/plans?canceled=true"]
    E -- "Paid" --> G["Stripe webhook /api/webhooks/stripe"]
    G --> H["Verify signature"]
    H --> I["Service-role update profiles.credits"]
    I --> J["Insert ai_usage_logs (negative cost = recharge)"]
    E -- "Paid" --> K["/app/credits?success=true"]
```

## 3. Sequence diagrams

### 3.1 Conversational agent with tools and provider fallback

`app/api/ai/agent/route.ts` + `lib/agent/run-agent.ts` + `lib/agent/tools.ts`.

```mermaid
sequenceDiagram
    autonumber
    participant UI as AgentChat (browser)
    participant API as POST /api/ai/agent
    participant DB as Supabase (RLS)
    participant GM as Gemini
    participant OA as OpenAI (fallback)

    UI->>API: messages[], listId
    API->>DB: auth.getUser, read profiles.credits
    alt not enough credits
        API-->>UI: 403 insufficient credits
    end
    API->>DB: load user lists for the system prompt
    loop up to 8 steps
        API->>GM: system prompt + neutral step history + tool schemas
        alt Gemini fails or returns empty
            API->>OA: same history converted to OpenAI messages
            OA-->>API: text and/or tool_calls
        else Gemini ok
            GM-->>API: text and/or functionCalls
        end
        opt tool calls returned
            API->>DB: run writes first, then get_* reads (user session)
            DB-->>API: results
        end
    end
    API->>DB: debit credits, insert ai_usage_logs
    API-->>UI: reply, changedListIds, listsChanged
    UI->>UI: invalidate TanStack Query caches for changed lists
```

The history is kept in a provider-neutral `Step` format, so if Gemini fails halfway through a multi-tool turn, OpenAI continues from the same state without re-running writes that already reached the database.

### 3.2 Live voice session (Gemini Live)

`app/api/ai/agent/live/route.ts`, `lib/agent/live-token.ts`, `hooks/use-live-agent.ts`.

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser (use-live-agent)
    participant API as Next.js API
    participant GM as Gemini Live
    participant DB as Supabase (RLS)

    B->>API: POST /api/ai/agent/live
    API->>GM: authTokens.create (uses 1, model, prompt, tools locked)
    GM-->>API: ephemeral token
    API->>DB: chargeCredits (first minute)
    API-->>B: token, model, maxMinutes
    B->>GM: live.connect(token) over WebSocket
    loop while talking
        B->>GM: 16 kHz PCM microphone audio
        GM-->>B: audio reply + transcriptions
        opt model calls a tool (BLOCKING)
            GM-->>B: toolCall
            B->>API: POST /api/ai/agent/tools
            API->>DB: executeTool with user session
            API-->>B: result, changedListIds
            B->>GM: sendToolResponse
        end
    end
    loop every minute
        B->>API: POST /api/ai/agent/live/minute
        alt out of credits
            API-->>B: 403, client closes the session
        end
    end
```

### 3.3 Alexa request

`app/api/alexa/route.ts`, `lib/alexa/*`.

```mermaid
sequenceDiagram
    autonumber
    participant U as User
    participant AX as Alexa service
    participant API as POST /api/alexa
    participant OA as OpenAI gpt-4o-mini
    participant DB as Supabase (user token, RLS)

    U->>AX: "add milk and eggs to the market list"
    AX->>API: AgentIntent with Query slot + signature headers + accessToken
    API->>API: verify cert chain, signature, timestamp, skill ID
    alt no linked account
        API-->>AX: LinkAccount card
    end
    API->>DB: load lists with Bearer accessToken
    API->>OA: parse sentence (Zod structured output)
    OA-->>API: action ADD_ITEM, items[], listName
    API->>DB: resolve list by name, insert items
    DB-->>API: rows actually written
    API-->>AX: speech built from the real result + undo info in session
    AX-->>U: spoken confirmation
```

Account linking reuses Supabase sessions as OAuth tokens: `/api/alexa/authorize` returns an authorization code that is the user's refresh token encrypted with AES-256-GCM (key derived from `ALEXA_CLIENT_SECRET`), and `/api/alexa/token` exchanges or refreshes it through `supabase.auth.refreshSession`.

## 4. Data model

Built from `supabase/schema.sql` and `supabase/migrations/*`. `profiles.id` references `auth.users.id`.

```mermaid
erDiagram
    PROFILES ||--o{ LISTS : "owns"
    PROFILES ||--o{ LIST_COLLABORATORS : "joins"
    LISTS ||--o{ LIST_COLLABORATORS : "has"
    LISTS ||--o{ ITEMS : "contains"
    LISTS ||--o{ LIST_MESSAGES : "has chat"
    LISTS ||--o{ LIST_INVITE_TOKENS : "invite links"
    LISTS ||--o{ PENDING_INVITATIONS : "e-mail invites"
    PROFILES ||--o{ ITEMS : "adds / checks"
    PROFILES ||--o{ LIST_MESSAGES : "writes"
    PROFILES ||--o{ RECIPES : "saves"
    PROFILES ||--o{ MY_PRODUCTS : "owns"
    PROFILES ||--o{ AI_USAGE_LOGS : "spends / earns"
    PROFILES ||--o{ API_TOKENS : "creates"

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
        text role "editor or viewer"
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
        int cost "negative = recharge or bonus"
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

Database functions worth knowing: `is_list_owner` / `is_list_collaborator` / `check_collab` (SECURITY DEFINER helpers that avoid recursive RLS policies), `join_list_via_token`, `handle_referral_reward` (trigger on `profiles` insert), `permanently_delete_old_lists`, `calculate_distance`, `is_admin`.

## 5. State diagrams

### 5.1 List lifecycle (soft delete)

```mermaid
stateDiagram-v2
    [*] --> Active : create
    Active --> Trashed : delete (set deleted_at)
    Trashed --> Active : restore via the restore endpoint
    Trashed --> Purged : permanently_delete_old_lists after 30 days
    Purged --> [*]
```

### 5.2 Live voice session (client)

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Connecting : start
    Connecting --> Listening : token ok + WebSocket open
    Connecting --> Idle : 403 credits / error
    Listening --> RunningTool : toolCall
    RunningTool --> Listening : sendToolResponse
    Listening --> Idle : user stops
    Listening --> Idle : minute charge returns 403
    Listening --> Idle : 10 minute limit
    Listening --> Idle : silence timeout
```

## 6. Key technical decisions and trade-offs

- **RLS as the single authorization layer.** Route handlers, the agent tools (`lib/agent/tools.ts`) and the Alexa endpoint all use a Supabase client carrying the user's JWT, so sharing rules are written once in SQL. Trade-off: early migrations show recursive-policy problems (`fix_recursive_policies`, `final_recursion_fix`, and a `disable_rls_for_testing` migration later reverted), solved with SECURITY DEFINER helper functions.
- **Service role only behind a check.** The MCP worker cannot carry a Supabase session, so it resolves a hashed `gl_live_` token to a user and calls `assertListAccess` before every list or item operation. This duplicates the RLS rule in TypeScript, which must be kept in sync.
- **Gemini as primary AI provider, OpenAI as fallback.** OCR, voice, vision, recipes and suggestions moved from OpenAI/Groq to Gemini to use one SDK and one key (comments in each route). The agent loop keeps a provider-neutral history so it can switch mid-conversation. Alexa still uses `gpt-4o-mini` because of the 8-second response limit (comment in `app/api/alexa/route.ts`).
- **Audio sent directly to a multimodal model.** `/api/ai/voice` sends the recording to Gemini, which transcribes and extracts items in one call instead of a separate Whisper step. Simpler and fewer round trips, but every voice note costs model tokens.
- **Ephemeral tokens for Gemini Live.** The browser streams audio straight to Gemini without seeing `GEMINI_API_KEY`; the token is single-use and locks model, prompt and tools. Tools still run on the server under RLS, and billing is per minute with a client heartbeat, which means a modified client could stop sending the heartbeat (the session is capped at 10 minutes).
- **Credits checked and debited in application code.** Each AI route reads `profiles.credits`, calls the model, then writes the new balance. Simple and fast (costs come from env, no DB lookup), but it is a read-then-write that is not atomic; concurrent calls could overspend. A Postgres function with `credits = credits - cost` would close the gap.
- **Polling for items, Realtime for chat and presence.** `useItems` refetches every 5 seconds while chat (`postgres_changes`) and the radar (presence/broadcast) use Supabase Realtime. Polling is predictable and survives flaky mobile connections, at the cost of latency and extra requests.
- **Optimistic UI with rollback.** List and item mutations update the TanStack Query cache in `onMutate` and restore the snapshot on error, which keeps checking items instant in the store.
- **Stripe webhook as the source of truth for payments.** Credits are only added after a signed `checkout.session.completed`. The handler does not yet deduplicate by event ID, so a retried webhook could credit twice.
- **Costs and prices in environment variables.** `services/settings.service.ts` reads costs and plan prices from env with defaults; a `system_settings` table exists but is not read by the AI routes. The open decision is documented in [admin/README.md](admin/README.md).
- **Dark-only PWA.** The theme is forced dark from the first render (`app/layout.tsx`) to avoid a theme flash and keep one visual language; see [design-system.md](design-system.md).
