# System design: GagaList

## Problem and user

People who buy groceries for the same home (couples, families, roommates) need one list that everyone can edit while someone is in the store. Before GagaList the author's household kept the list in a chat thread, where items get lost between messages and nobody knows what was already bought.

GagaList is a Progressive Web App where a list has an owner and collaborators, changes show up for everyone in real time, and AI turns photos, voice notes and recipes into items. The same lists can also be managed from an Alexa skill and from AI clients through an MCP server.

## End to end flow

```mermaid
flowchart LR
  subgraph Clients
    PWA["PWA (Next.js, React 19)<br/>browser or installed"]
    Alexa["Alexa device"]
    MCPClient["MCP client<br/>(e.g. Claude)"]
  end

  subgraph Vercel["Vercel: Next.js app"]
    MW["middleware.ts<br/>session refresh + redirect"]
    API["Route handlers<br/>app/api/*"]
    Agent["Agent loop<br/>lib/agent/run-agent.ts"]
  end

  subgraph Supabase
    Auth["Auth"]
    DB[("Postgres + RLS")]
    RT["Realtime<br/>presence, broadcast,<br/>postgres_changes"]
    Storage["Storage (avatars)"]
  end

  Worker["Cloudflare Worker<br/>gagalist-mcp-worker"]
  Gemini["Google Gemini<br/>(text, vision, audio, Live)"]
  OpenAI["OpenAI<br/>(fallback, Alexa parser)"]
  Stripe["Stripe Checkout"]
  Push["Web Push service"]

  PWA --> MW --> API
  PWA <--> RT
  PWA -- "ephemeral token" --> Gemini
  PWA --> Auth
  API --> DB
  API --> Agent
  Agent --> Gemini
  Agent --> OpenAI
  API --> Stripe
  Stripe -- "webhook" --> API
  API --> Push --> PWA
  Alexa --> API
  MCPClient --> Worker --> DB
  API --> Storage
```

### One action, step by step: "add milk and eggs to the market list" in the assistant chat

1. The chat component posts the last messages and the current `listId` to `POST /api/ai/agent` (`app/api/ai/agent/route.ts`).
2. The route reads the user from the Supabase session cookie and returns 401 without one. The body is validated with Zod (max 2,000 characters per message, last message must be from the user).
3. It reads the cost of the feature from `SettingsService` and the user's credit balance from `profiles`; with too few credits it returns 403.
4. `loadPromptLists` (`lib/agent/server.ts`) loads the user's lists, and `buildAgentSystemPrompt` (`lib/agent/prompt.ts`) puts them in the system prompt.
5. `runAgent` (`lib/agent/run-agent.ts`) calls Gemini with the tool declarations from `lib/agent/tools.ts`. The model answers with tool calls such as `add_items`.
6. `executeTool` runs each call against Supabase with the user's own client, so Row Level Security applies. Writes run before reads in the same step, so a `get_*` call sees the new items.
7. The tool results go back to the model, up to 8 steps. If Gemini fails at any step, the same neutral history is replayed on OpenAI without repeating writes that already happened.
8. The route debits the credits, inserts a row in `ai_usage_logs`, and returns the reply plus the ids of the lists that changed, so the client can refresh those queries.

## Data

Postgres on Supabase. Schema in `supabase/schema.sql`, changes in `supabase/migrations/`.

| Table | What it holds | Main relations |
|---|---|---|
| `profiles` | One row per auth user: name, avatar, credits, admin flag, push subscription, opt-in location | `id` = `auth.users.id` |
| `lists` | Shopping lists, with soft delete (`deleted_at`) and manual ordering | `owner_id` → `profiles` |
| `list_collaborators` | Who else can use a list, with a role | `list_id` → `lists`, `user_id` → `profiles` |
| `items` | List items: quantity, unit, category, price, notes, who added and who checked it | `list_id` → `lists` |
| `list_invite_tokens` | Link and QR code invitations | `list_id` → `lists` |
| `pending_invitations` | Invitations by e-mail for people who have no account yet | `list_id` → `lists` |
| `list_messages` | Per-list chat | `list_id` → `lists` |
| `my_products`, `global_products` | Personal product catalog and a curated global catalog | `my_products.user_id` → `profiles` |
| `recipes` | Saved recipes | user owned |
| `ai_usage_logs` | One row per AI call: feature, credits spent, model | `user_id` → `profiles` |
| `system_settings` | AI prices in credits and plan configuration, editable by admins | none |
| `api_tokens` | Personal tokens for the MCP server, stored as SHA-256 hashes with a short preview | `user_id` → `profiles` |

Who can read and write:

- Row Level Security is enabled on the tables. List access goes through two `SECURITY DEFINER` helpers, `is_list_owner` and `is_list_collaborator`, which avoid recursive policies (`supabase/migrations/20260319041000_deep_fix_visibility.sql`).
- The owner manages a list and its collaborators; collaborators read and edit items. Profiles are visible to the user and to people who share a list with them.
- Admin-only tables (`system_settings`, global catalog curation) check `is_admin` in their policies.
- A few server paths use the service role key and skip RLS: the Stripe webhook, the admin panel, the e-mail lookup and collaborator insert for invitations (`services/lists.service.ts`) and the MCP worker. In these paths the caller is identified first (Stripe signature, admin guard, session or hashed token) and the remaining rules live in application code.

## Decisions

| Decision | Discarded alternative | Why | Cost accepted |
|---|---|---|---|
| Gemini as the main model, OpenAI as fallback, with a provider-neutral step history (`lib/agent/run-agent.ts`) | One provider only | Gemini Flash-Lite is cheap and fast for tool calling; a fallback keeps the assistant up when one provider fails mid-conversation | Two SDKs and two message formats to keep in sync; tool schemas must work on both |
| Real-time voice through the Gemini Live API with a single-use ephemeral token (`lib/agent/live-token.ts`) | Stream audio through the Next.js server | The browser talks to Gemini directly, the API key never leaves the server, and the token locks model, prompt and tools | Credits are charged per minute by a separate call (`app/api/ai/agent/live/minute`); sessions are capped at 10 minutes |
| Credits are added only by the Stripe webhook (`app/api/webhooks/stripe/route.ts`) | Add credits on the success redirect | The webhook is signed by Stripe and does not depend on the user's browser coming back | Needs the webhook secret and the service role key on the server |
| MCP server as a separate Cloudflare Worker with hashed personal tokens (`gagalist-mcp-worker/`) | An MCP route inside the Next.js app | Independent deploy and runtime for a stateless JSON-RPC endpoint, with its own CI workflow | The worker uses the service role key, so the owner-or-collaborator rule is repeated in its code instead of coming from RLS |
| Admin access checked on the server before rendering (`lib/admin/guard.ts`) | Check `is_admin` in the client | Previously the admin check ran in the browser after the page was already delivered | Every admin page does an extra profile query on the server |
| Soft delete for lists, with a trash page and a restore route | Hard delete | Lists are shared; deleting one by mistake affects other people | Queries must filter `deleted_at`, and old rows stay in the table |
| Installable PWA with a custom service worker for push (`next.config.ts`, `worker/index.ts`) | Native apps | One codebase for Android, iOS and desktop | Push and install behave differently per browser, especially on iOS |

## Paradigms and patterns

- **Declarative UI:** React components and App Router pages in `app/` and `components/`.
- **Declarative server state:** TanStack Query hooks with query keys and cache invalidation in `hooks/use-items.ts` and `hooks/use-lists.ts`.
- **Event driven:**
  - Supabase Realtime presence and broadcast for the live map and "nudges" in `hooks/use-presence.ts`.
  - `postgres_changes` subscription for the list chat in `components/lists/list-chat.tsx`.
  - Stripe webhook in `app/api/webhooks/stripe/route.ts`.
  - Service worker `push` events in `worker/index.ts`.
- **Tools as data plus a dispatcher:** `AGENT_TOOLS` (JSON schemas) and `executeTool` in `lib/agent/tools.ts`, shared by the chat agent and the Live voice session.
- **Strategy / adapter:** each AI provider is an object with the same `call(system, steps)` signature in `lib/agent/run-agent.ts`.
- **Service modules:** plain objects with data access methods (`ListsService`, `ItemsService`, `MyProductsService`, `SettingsService`) in `services/`.
- **Validation at the boundary:** Zod schemas in `app/api/ai/agent/route.ts`, and structured output with `zodResponseFormat` for the Alexa intent parser in `app/api/alexa/route.ts`.
- **Logic in the database:** RLS policies, `SECURITY DEFINER` helpers and a referral trigger that credits the person who sent the invite (`supabase/migrations/20260322150000_referral_system.sql`).

## Security

- **Authentication:** Supabase Auth with e-mail and password or magic link. `middleware.ts` refreshes the session cookie on every request and sends anonymous users back to `/`, except on public paths (landing, privacy, terms, auth callbacks, webhooks, Alexa and MCP endpoints, which authenticate on their own).
- **Authorization:** RLS in Postgres for user-facing queries; server-side admin guard; route handlers check the user before any AI call.
- **External callers:**
  - Stripe events are verified with `stripe.webhooks.constructEvent`.
  - Alexa requests are verified as Amazon requires: certificate chain URL, certificate chain, SHA-256 signature, timestamp skew and skill id (`lib/alexa/verify-request.ts`). Account linking uses OAuth (`lib/alexa/oauth.ts`).
  - MCP tokens are stored only as SHA-256 hashes.
- **Secrets:** all keys come from environment variables (`.env.example`). The Gemini key stays on the server; the browser receives only ephemeral Live tokens. Manual scripts and Playwright specs read the test account from `TEST_USER_EMAIL` and `TEST_USER_PASSWORD`.
- **Personal data:** e-mail, name, avatar, push subscription and, only when the user turns it on, the last known location (`location_enabled` defaults to false).
- **What is still weak:**
  - The credit debit in AI routes is a read followed by an update, so two parallel requests can spend the same balance once.
  - Service role usage in `services/` and in the MCP worker means a bug in those checks is not caught by RLS.
  - The migration history includes a step that turned RLS off for testing (`20260319010500_disable_rls_for_testing.sql`), re-enabled by the next migration. The current policies should be checked against the live database, not only against the migration files.

## Operation and cost

- **Where it runs:** the Next.js app on Vercel (route handlers on the Node.js runtime, the agent route with a 60 s limit); database, auth, realtime and storage on Supabase; the MCP worker on Cloudflare Workers, deployed by `.github/workflows/deploy-mcp-worker.yml` with a typecheck, a build and a smoke test.
- **What costs money:** AI calls are the variable cost. Each call is logged in `ai_usage_logs`, and `lib/admin/costs.ts` holds an estimated cost per feature that the admin panel uses to compare spend with credits sold. Credit prices per feature live in `system_settings`.
- **How I know it broke:** server logs on Vercel and Cloudflare, the admin panel numbers, and Microsoft Clarity session data when `NEXT_PUBLIC_CLARITY_ID` is set. There is no error tracking service or alerting yet.

## Limits and scale

What breaks first with 10 times more use:

1. **AI spend and provider rate limits.** Every AI action is a synchronous provider call inside a request, with no queue and no per-user rate limit beyond the credit balance.
2. **Credit consistency.** The read-then-update debit becomes a real double-spend risk under concurrent requests.
3. **Realtime channels.** One presence channel per open list plus chat subscriptions grow with active shoppers and count against Supabase Realtime quotas.
4. **Admin metrics.** `lib/admin/metrics.ts` aggregates in the request; indexes were added in `20261021090000_admin_metrics_indexes.sql`, but larger tables will need pre-aggregated views.

## Next milestones

| Milestone | Value for the user | Done when |
|---|---|---|
| Atomic credit debit in a Postgres function | Credits are never spent twice or lost on a failed call | Every AI route debits through one RPC and a concurrent test passes |
| CI for the web app | Fewer broken deploys | Lint, type check and build run on every pull request |
| Unit tests for the agent loop and AI parsers | Assistant changes do not silently break list editing | Tests cover tool ordering, provider fallback and JSON extraction |
| Error tracking and alerts | Problems are noticed before users report them | Server errors from AI and payment routes raise an alert |
| Typed Supabase client everywhere | Schema changes fail at build time instead of in production | No `any` casts left around Supabase calls |
