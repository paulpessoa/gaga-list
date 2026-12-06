# GagaList

Shared grocery lists for people who shop together. Lists sync in real time between family members, and AI turns a photo, a voice note or a recipe into list items.

[Live app](https://gaga-list.vercel.app) · [Demo video (YouTube Shorts)](https://youtube.com/shorts/-s8xaNOKgGY) · [System design](docs/SYSTEM_DESIGN.md) · [Leia em português](README.pt-BR.md)

| Desktop | Mobile |
|---|---|
| ![Landing page on desktop](docs/screenshots/desktop.png) | ![Landing page on mobile](docs/screenshots/mobile.png) |

## What it is and who it is for

GagaList started as a tool for the author's own household: two people buying groceries for the same home, tired of keeping the list in a chat thread. It is a Progressive Web App (installable on Android, iOS and desktop) with:

- **Shared lists in real time.** Owners invite collaborators by link or QR code. Item changes, a per-list chat and "nudge" push notifications reach everyone on the list.
- **"Cadê Tu?" map.** Optional live location of the people shopping on the same list, using Supabase Realtime presence and Leaflet.
- **AI input.** Photo of a handwritten list or a flyer (OCR and vision), voice transcription, recipe ideas from what is already on the list, and item suggestions.
- **Conversational assistant.** A chat (and a real-time voice mode) that reads and edits lists through function calling.
- **Credits.** AI features spend credits ("grãos"). New users get a starting balance, inviting someone who signs up adds more, and packs can be bought through Stripe Checkout.
- **Other entry points.** An Alexa skill and an MCP server (Cloudflare Worker) let voice assistants and AI clients such as Claude manage the same lists.
- **Admin panel** at `/admin` with usage, AI cost and curation views, guarded on the server.

The interface is in Brazilian Portuguese.

## Stack

| Layer | Technology |
|---|---|
| Web app | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS 4, Framer Motion |
| Server state | TanStack Query |
| Backend | Next.js route handlers on Vercel, Supabase (Postgres, Auth, Realtime, Storage, Row Level Security) |
| AI | Google Gemini (main provider, including the Live API for voice), OpenAI (fallback for the assistant and the Alexa intent parser) |
| Payments | Stripe Checkout and webhooks |
| PWA and push | `@ducanh2912/next-pwa`, custom service worker in `worker/`, Web Push with VAPID |
| Integrations | Alexa custom skill (`app/api/alexa`), MCP server on Cloudflare Workers (`gagalist-mcp-worker/`) |
| Tests | Playwright end-to-end specs in `tests/` |

## Running locally

Requirements: Node.js 20 or newer and a Supabase project.

```bash
npm ci
cp .env.example .env.local   # fill in Supabase, AI, Stripe and VAPID values
npm run dev                  # http://localhost:3000
```

1. Apply the SQL files in `supabase/migrations/` to your Supabase project, in order (for example with `supabase db push`).
2. At minimum the app needs `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY`. AI features need `GEMINI_API_KEY` (and optionally `OPENAI_API_KEY`); payments need the Stripe keys; push needs the VAPID pair.
3. Other commands: `npm run build`, `npm run lint`, `npx tsc --noEmit`.

End-to-end tests and the manual scripts in `scripts/` log in with a dedicated test account. Create one in your own Supabase project and set `TEST_USER_EMAIL` and `TEST_USER_PASSWORD` in `.env.local`; the specs skip themselves when these are missing.

```bash
npx playwright test
```

The MCP worker has its own README in [`gagalist-mcp-worker/`](gagalist-mcp-worker/README.md), and the Alexa skill setup is described in [`docs/ALEXA_SKILL_DOCUMENTATION.md`](docs/ALEXA_SKILL_DOCUMENTATION.md).

## Project layout

```
app/              pages (landing, /app, /admin) and API route handlers
components/       UI grouped by feature (lists, dashboard, agent, admin, navigation)
hooks/            client hooks (TanStack Query, presence, audio, haptics)
lib/              Supabase clients, AI agent, Alexa helpers, admin metrics
services/         data access used by hooks and routes
supabase/         schema, migrations and auth e-mail templates
worker/           service worker code (push notifications)
gagalist-mcp-worker/  MCP server deployed to Cloudflare Workers
tests/            Playwright specs
scripts/          manual diagnostic scripts (not part of CI)
```

## Status

The app is deployed on Vercel and in use. It is maintained by one developer.

Known gaps:

- Automated tests are limited to two Playwright flows that need a real test account; there are no unit tests yet.
- CI (GitHub Actions) only covers the MCP worker. The web app is built by Vercel on each push.
- Some Supabase calls are typed with `any` instead of the generated database types.
- Credit debits are done in the route handler (read, then update) rather than in a single database operation.

## Next steps

- Move credit debits into an atomic Postgres function and call it from every AI route.
- Add unit tests for the agent loop and the AI parsers, and run lint, type check and tests in CI for the web app.
- Replace the remaining `any` casts with the generated Supabase types.
- Upgrade to Next.js 16 and the pending major versions of Stripe and ESLint.

## Author

Paul Pessoa, frontend and product engineer. [github.com/paulpessoa](https://github.com/paulpessoa)
