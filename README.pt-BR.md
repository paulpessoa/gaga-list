# GagaList

Listas de compras compartilhadas para quem faz mercado junto. As listas sincronizam em tempo real entre as pessoas da casa, e a IA transforma foto, áudio ou receita em itens da lista.

[App no ar](https://gaga-list.vercel.app) · [Vídeo de demonstração (YouTube Shorts)](https://youtube.com/shorts/-s8xaNOKgGY) · [System design (em inglês)](docs/SYSTEM_DESIGN.md) · [Read in English](README.md)

| Desktop | Celular |
|---|---|
| ![Página inicial no desktop](docs/screenshots/desktop.png) | ![Página inicial no celular](docs/screenshots/mobile.png) |

## O que é e para quem

O GagaList nasceu para a casa do próprio autor: duas pessoas comprando para o mesmo lar, cansadas de manter a lista numa conversa de WhatsApp. É um Progressive Web App (instalável no Android, no iOS e no desktop) com:

- **Listas compartilhadas em tempo real.** O dono convida colaboradores por link ou QR Code. Mudanças nos itens, um chat por lista e notificações push de "cutucada" chegam a todos da lista.
- **Mapa "Cadê Tu?".** Localização ao vivo, opcional, de quem está comprando na mesma lista, com presença do Supabase Realtime e Leaflet.
- **Entrada por IA.** Foto de lista escrita à mão ou de encarte (OCR e visão), transcrição de áudio, ideias de receita com o que já está na lista e sugestões de itens.
- **Assistente conversacional.** Um chat (e um modo de voz em tempo real) que lê e edita as listas por function calling.
- **Créditos.** Os recursos de IA gastam créditos ("grãos"). Conta nova ganha um saldo inicial, convidar alguém que se cadastra rende mais, e pacotes podem ser comprados pelo Stripe Checkout.
- **Outras portas de entrada.** Uma skill da Alexa e um servidor MCP (Cloudflare Worker) deixam assistentes de voz e clientes de IA, como o Claude, mexer nas mesmas listas.
- **Painel admin** em `/admin`, com uso, custo de IA e curadoria, protegido no servidor.

A interface é em português do Brasil.

## Stack

| Camada | Tecnologia |
|---|---|
| App web | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS 4, Framer Motion |
| Estado do servidor | TanStack Query |
| Backend | Route handlers do Next.js na Vercel, Supabase (Postgres, Auth, Realtime, Storage, Row Level Security) |
| IA | Google Gemini (provedor principal, incluindo a Live API para voz), OpenAI (fallback do assistente e parser de intenções da Alexa) |
| Pagamentos | Stripe Checkout e webhooks |
| PWA e push | `@ducanh2912/next-pwa`, service worker próprio em `worker/`, Web Push com VAPID |
| Integrações | Skill da Alexa (`app/api/alexa`), servidor MCP no Cloudflare Workers (`gagalist-mcp-worker/`) |
| Testes | Specs end-to-end com Playwright em `tests/` |

## Como rodar

Requisitos: Node.js 20 ou mais novo e um projeto no Supabase.

```bash
npm ci
cp .env.example .env.local   # preencha Supabase, IA, Stripe e VAPID
npm run dev                  # http://localhost:3000
```

1. Aplique os arquivos SQL de `supabase/migrations/` no seu projeto Supabase, em ordem (por exemplo com `supabase db push`).
2. O mínimo para o app subir é `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY`. Os recursos de IA pedem `GEMINI_API_KEY` (e, opcionalmente, `OPENAI_API_KEY`); pagamentos pedem as chaves do Stripe; push pede o par VAPID.
3. Outros comandos: `npm run build`, `npm run lint`, `npx tsc --noEmit`.

Os testes end-to-end e os scripts manuais de `scripts/` entram com uma conta de teste dedicada. Crie uma no seu próprio Supabase e defina `TEST_USER_EMAIL` e `TEST_USER_PASSWORD` no `.env.local`; sem elas, as specs são puladas.

```bash
npx playwright test
```

O worker MCP tem README próprio em [`gagalist-mcp-worker/`](gagalist-mcp-worker/README.md), e a configuração da skill da Alexa está em [`docs/ALEXA_SKILL_DOCUMENTATION.md`](docs/ALEXA_SKILL_DOCUMENTATION.md).

## Estrutura

```
app/              páginas (landing, /app, /admin) e route handlers da API
components/       UI agrupada por funcionalidade (listas, dashboard, agente, admin, navegação)
hooks/            hooks do cliente (TanStack Query, presença, áudio, vibração)
lib/              clientes do Supabase, agente de IA, Alexa, métricas do admin
services/         acesso a dados usado por hooks e rotas
supabase/         schema, migrations e templates de e-mail de autenticação
worker/           código do service worker (notificações push)
gagalist-mcp-worker/  servidor MCP publicado no Cloudflare Workers
tests/            specs do Playwright
scripts/          scripts manuais de diagnóstico (fora da CI)
```

## Estado

O app está publicado na Vercel e em uso. Um desenvolvedor mantém o projeto.

Lacunas conhecidas:

- Os testes automatizados se resumem a dois fluxos do Playwright que precisam de conta de teste real; ainda não há testes unitários.
- A CI (GitHub Actions) cobre só o worker MCP. O app web é buildado pela Vercel a cada push.
- Algumas chamadas ao Supabase usam `any` em vez dos tipos gerados do banco.
- O débito de créditos acontece no route handler (lê e depois atualiza), e não numa operação única no banco.

## Próximos passos

- Levar o débito de créditos para uma função atômica no Postgres e chamá-la em todas as rotas de IA.
- Criar testes unitários para o loop do agente e os parsers de IA, e rodar lint, checagem de tipos e testes na CI do app web.
- Trocar os `any` restantes pelos tipos gerados do Supabase.
- Atualizar para o Next.js 16 e para as versões major pendentes do Stripe e do ESLint.

## Autor

Paul Pessoa, frontend e product engineer. [github.com/paulpessoa](https://github.com/paulpessoa)
