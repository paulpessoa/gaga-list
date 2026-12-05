**English** | [Português](README.pt-BR.md)

<p align="center">
  <img src="public/icons/icon-192x192.png" alt="GagaList icon" width="96" />
</p>

# GagaList

Collaborative grocery lists for couples and families, with real-time chat and presence, AI that turns photos and voice into list items, and an assistant that edits your lists by text, live voice, Alexa or MCP.

[![Next.js](https://img.shields.io/badge/Next.js-15-black?style=flat-square&logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-38B2AC?style=flat-square&logo=tailwind-css)](https://tailwindcss.com/)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%7C%20Auth%20%7C%20Realtime-3ECF8E?style=flat-square&logo=supabase)](https://supabase.com/)
[![Gemini](https://img.shields.io/badge/Google-Gemini-4285F4?style=flat-square&logo=google)](https://ai.google.dev/)
[![Stripe](https://img.shields.io/badge/Stripe-Checkout-635BFF?style=flat-square&logo=stripe&logoColor=white)](https://stripe.com/)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?style=flat-square&logo=cloudflare&logoColor=white)](https://workers.cloudflare.com/)
[![Vercel](https://img.shields.io/badge/Vercel-Deploy-000000?style=flat-square&logo=vercel)](https://vercel.com/)

## Demo

- **Video (recorded on a phone):** [GagaList on YouTube Shorts](https://youtube.com/shorts/-s8xaNOKgGY) — shows the haptic feedback, the AI features and the mobile flow.
- **Web app:** [gaga-list.vercel.app](https://gaga-list.vercel.app) (the production URL used by the Alexa skill setup in [docs/ALEXA_SKILL_DOCUMENTATION.md](docs/ALEXA_SKILL_DOCUMENTATION.md)). Sign-in is required past the landing page.

## About / Problem

GagaList started from a real need: helping me and my wife shop faster and stay organized. Using WhatsApp for groceries meant duplicated items, lost messages and nobody knowing what had already been bought.

GagaList keeps one shared list per trip, shows who is in the store and where, and lets you fill a list by photo, voice or a quick chat with an assistant instead of typing every item. It is a mobile-first PWA built to be used every day, with a desktop layout and an admin back office on top.

## Features

**Lists and collaboration**
- Create, edit and soft-delete lists, with a trash page and restore (`/app/trash`, `deleted_at` + a SQL cleanup function for lists older than 30 days).
- Rich items: quantity, unit, category, price, notes, who checked it and when; running totals per list.
- Share a list by QR code or invite link (24-hour tokens joined through the `join_list_via_token` RPC) or by e-mail invite.
- Per-list chat backed by Supabase Realtime (`postgres_changes` on `list_messages`).
- "Cadê Tu?" radar: live location of collaborators on a Leaflet map via Supabase Realtime Presence, plus a "nudge" broadcast.
- Web Push notifications (VAPID + `web-push`) when a collaborator nudges you or the app is closed.

**AI (paid with "grãos", an in-app credit)**
- **Photo → list (OCR):** handwritten or printed lists become structured items with a suggested title.
- **Voice → list:** recorded audio is sent to Gemini, which transcribes and extracts items in one call.
- **Product vision:** identify a product from a photo (name, brand, category, suggested uses).
- **Recipes:** generate recipes from your list or from a single item, save them to "Meu Livro", and turn a recipe back into a list (deep link `/app/recipes?items=a,b`).
- **Conversational agent:** a chat assistant that reads and changes your lists through 9 tools (`get_lists`, `add_items`, `set_items_purchased`, ...). Gemini is the primary model; OpenAI is the automatic fallback.
- **Live voice mode:** real-time voice conversation with Gemini Live, billed per minute.

**Integrations**
- **Alexa skill (pt-BR):** one free-form intent; `gpt-4o-mini` parses the sentence into a typed action, the result is applied with the user's RLS session, and Alexa speaks only what actually happened. Includes request signature verification and an OAuth account-linking flow.
- **MCP server:** a Cloudflare Worker exposing list tools to MCP clients (e.g. Claude), authenticated by personal `gl_live_...` tokens that are stored only as SHA-256 hashes. Tokens are created at `/app/developer`.

**Monetization and admin**
- Credit packs sold through Stripe Checkout; a signed webhook adds the credits after payment.
- Referral bonus: a database trigger rewards the inviter when an invited e-mail signs up.
- `/admin` back office (server-side `requireAdmin()` guard): users, AI usage and estimated cost per model/feature, revenue, product curation into a global catalog.

## Tech stack

| Layer | Tech | Why |
|---|---|---|
| Framework | Next.js 15 (App Router), React 19, TypeScript | Route handlers keep API keys and credit logic on the server; one codebase for UI and API |
| Styling | Tailwind CSS 4 (`@theme` tokens in `app/globals.css`), Framer Motion, Vaul | Dark "Obsidian" design system, spring animations and native-feeling bottom sheets |
| Server state | TanStack Query 5 | Caching, optimistic updates with rollback, 5 s polling for list items |
| Backend / DB | Supabase (Postgres, Auth, Realtime, Storage) with RLS | Authorization lives in the database, so the app, the agent and Alexa share the same rules |
| AI | Google Gemini (`@google/generative-ai`, `@google/genai` for Live), OpenAI (`gpt-4o-mini`) | One provider for vision, audio and text; OpenAI as agent fallback and for Alexa's low-latency parsing |
| Validation | Zod | Request bodies and structured LLM output (Alexa intent schema) |
| Payments | Stripe Checkout + webhook | Credits are only granted after a signed `checkout.session.completed` event |
| PWA / Push | `@ducanh2912/next-pwa`, custom service worker (`worker/index.ts`), `web-push` | Installable app and background notifications |
| Maps / QR | Leaflet + React Leaflet, `html5-qrcode`, `qrcode.react` | Collaborator radar and QR invites |
| Charts | Recharts | Credits history and admin trend charts |
| MCP | Cloudflare Workers + `@modelcontextprotocol/sdk` | Stateless Streamable HTTP server deployed by GitHub Actions |
| Testing | Playwright | E2E flows (login, dashboard, list detail, recipes) |

## Architecture

```mermaid
flowchart LR
    U["User (PWA / browser)"] --> N["Next.js app on Vercel"]
    A["Alexa"] --> N
    M["MCP client"] --> W["Cloudflare Worker (MCP)"]
    N --> S[("Supabase: Postgres + Auth + Realtime + Storage")]
    W --> S
    U -. "Realtime chat / presence" .-> S
    N --> G["Google Gemini"]
    N --> O["OpenAI"]
    U -. "Live voice (ephemeral token)" .-> G
    N --> P["Stripe"]
    P -- "webhook" --> N
```

Full diagrams (components, user flows, sequence diagrams, ER model, design trade-offs): [docs/architecture.md](docs/architecture.md).

## Getting started

### Prerequisites
- Node.js 20+ and npm
- A Supabase project (or the Supabase CLI for local development)
- A Gemini API key for the AI features (OpenAI key optional: agent fallback and Alexa)
- Stripe keys only if you want to test checkout

### Install

```bash
git clone https://github.com/paulpessoa/gaga-list.git
cd gaga-list
npm install
cp .env.example .env.local   # then fill in the values
```

> Note: [docs/REVISAO-2026-10.md](docs/REVISAO-2026-10.md) records that `package-lock.json` is out of sync with `package.json`, so use `npm install` rather than `npm ci`.

### Database

Apply the schema and migrations in `supabase/` to your project:

```bash
supabase link --project-ref <your-project-ref>
supabase db push
```

See [docs/MIGRATIONS-GEMINI.md](docs/MIGRATIONS-GEMINI.md) for the step-by-step used in this project. To access `/admin`, set `profiles.is_admin = true` for your user ([docs/admin/README.md](docs/admin/README.md)).

### Environment variables

Names only; see `.env.example`. Never commit real values.

| Variable | Required | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Supabase client (browser and server) |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes (server) | Admin metrics and the Stripe webhook (bypasses RLS, server-only) |
| `GEMINI_API_KEY` | For AI | OCR, voice, vision, recipes, suggestions, agent, Live |
| `OPENAI_API_KEY` | Optional | Agent fallback and Alexa intent parsing |
| `GEMINI_AGENT_MODEL`, `OPENAI_AGENT_MODEL`, `GEMINI_LIVE_MODEL`, `GEMINI_LIVE_VOICE` | Optional | Override default models / voice |
| `APP_URL` | Optional | Base URL for auth redirects and Stripe return URLs (falls back to request origin) |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | For push | Web Push |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | For payments | Stripe Checkout and webhook |
| `NEXT_PUBLIC_COST_*` (`RECIPE`, `OCR`, `VISION`, `VOICE`, `SUGGESTION`, `AGENT`, `LIVE_MINUTE`), `NEXT_PUBLIC_REFERRAL_BONUS` | Optional | Credit cost per AI feature (defaults in `services/settings.service.ts`) |
| `NEXT_PUBLIC_PLAN_BROTO_CENTS`, `NEXT_PUBLIC_PLAN_COLHEITA_CENTS`, `NEXT_PUBLIC_PLAN_FAZENDA_CENTS` | Optional | Credit pack prices in cents |
| `NEXT_PUBLIC_CLARITY_ID` | Optional | Microsoft Clarity (only loaded when set) |
| `ALEXA_SKILL_ID`, `ALEXA_CLIENT_ID`, `ALEXA_CLIENT_SECRET`, `ALEXA_REDIRECT_URIS` | For Alexa | Skill verification and account linking (see the Alexa doc) |
| `TEST_USER_EMAIL`, `TEST_USER_PASSWORD` | For E2E | Test account used by the Playwright specs |

The MCP worker has its own `gagalist-mcp-worker/.dev.vars.example` (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`).

### Run, build, lint, test

```bash
npm run dev          # http://localhost:3000
npm run build        # production build (also generates the service worker)
npm run start        # serve the build
npm run lint         # ESLint (eslint-config-next)
npx playwright test  # E2E; starts `npm run dev` automatically, reads .env.local
```

MCP worker:

```bash
cd gagalist-mcp-worker
npm install
cp .dev.vars.example .dev.vars
npx wrangler dev     # http://localhost:8787
```

## Project structure

```text
app/
  page.tsx               Landing page + sign-in (magic link / password)
  app/                   Authenticated PWA: lists, list detail, map, recipes, people, credits, plans, profile, developer
  admin/                 Back office (overview, users, AI usage, curation, settings)
  api/                   Route handlers: lists, ai/*, alexa/*, auth/*, checkout, webhooks/stripe, push
  alexa/link/            Account-linking login page opened by the Alexa app
components/              UI by domain (dashboard, lists, agent, navigation, admin, ui)
hooks/                   TanStack Query hooks, presence, live agent, audio recorder, haptics
lib/
  agent/                 Agent loop, tools, prompt, Gemini Live token
  alexa/                 Request verification, OAuth helpers, speech formatting
  admin/                 requireAdmin guard, metrics, AI cost table
  supabase/              Browser, server and middleware clients
services/                Data access (lists, items, products, settings/pricing)
supabase/                schema.sql, migrations, auth e-mail templates
gagalist-mcp-worker/     Cloudflare Worker MCP server
worker/                  Custom service worker code (push + notification click)
alexa/                   Alexa interaction model (pt-BR)
tests/                   Playwright E2E specs
scripts/                 Manual scripts for testing AI flows and DB behaviour
docs/                    Product, architecture, design system and operations docs
```

## Documentation

| Doc | Content |
|---|---|
| [docs/architecture.md](docs/architecture.md) | System context, user flows, sequence diagrams, data model, trade-offs |
| [docs/design-system.md](docs/design-system.md) | "Obsidian" tokens, typography, components, accessibility |
| [docs/product/BLUEPRINT.md](docs/product/BLUEPRINT.md) | Navigation flowchart / information architecture (PT) |
| [docs/product/VISION.md](docs/product/VISION.md) | Product vision, routes and UX principles (PT) |
| [docs/ALEXA_SKILL_DOCUMENTATION.md](docs/ALEXA_SKILL_DOCUMENTATION.md) | Alexa skill setup and testing (PT) |
| [docs/alexa-plano-melhorias.html](docs/alexa-plano-melhorias.html) | Alexa skill improvement plan (PT) |
| [docs/admin/README.md](docs/admin/README.md) | Admin panel, security and metrics (PT) |
| [gagalist-mcp-worker/README.md](gagalist-mcp-worker/README.md) | MCP worker tools, local run and deploy (PT) |
| [docs/MIGRATIONS-GEMINI.md](docs/MIGRATIONS-GEMINI.md) | How migrations are applied (PT) |
| [docs/REVISAO-2026-10.md](docs/REVISAO-2026-10.md) | Oct/2026 review: layout, cleanup and pending tech debt (PT) |
| [docs/BACKLOG.md](docs/BACKLOG.md), [TODO.md](TODO.md) | Prioritized backlog (PT) |
| [docs/JOURNAL.md](docs/JOURNAL.md), [docs/HEARTBEAT.md](docs/HEARTBEAT.md) | Development journal and current-state checkpoint (PT) |
| [internacionalizar.md](internacionalizar.md) | i18n plan with next-intl (PT) |

## Roadmap

From [TODO.md](TODO.md), [docs/BACKLOG.md](docs/BACKLOG.md) and [docs/REVISAO-2026-10.md](docs/REVISAO-2026-10.md):

- [ ] Gamification to earn credits: daily check-in and task rewards (the referral bonus already exists).
- [ ] Spending analytics / price history dashboards.
- [ ] Global search across lists.
- [ ] Error monitoring (Sentry) and better product metrics (`last_seen_at`, funnel, cohorts).
- [ ] Wider test coverage: unit tests (Vitest) and Playwright for the AI flows.
- [ ] Desktop UX: two-column list page on `xl`, keyboard shortcuts, hover states.
- [ ] Tech debt: replace hardcoded hex values with theme tokens, remove duplicated dependencies, fix lint errors that block `next build`.
- [ ] Internationalization (next-intl) — see [internacionalizar.md](internacionalizar.md).

## License

No license file is included yet, so all rights are reserved by the author by default.

## Author

**Paul Pessoa** — Frontend Engineer, Brazil

- GitHub: [@paulpessoa](https://github.com/paulpessoa)
- LinkedIn: [linkedin.com/in/paulmspessoa](https://linkedin.com/in/paulmspessoa)

The project was built with AI-assisted tooling (Claude Code, Gemini CLI, Google Stitch for design tokens, Supabase MCP for database work).
