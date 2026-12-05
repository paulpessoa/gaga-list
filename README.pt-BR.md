[English](README.md) | **Português**

<p align="center">
  <img src="public/icons/icon-192x192.png" alt="Ícone do GagaList" width="96" />
</p>

# GagaList

Listas de compras colaborativas para casais e famílias, com chat e presença em tempo real, IA que transforma fotos e áudio em itens, e uma assistente que edita suas listas por texto, voz ao vivo, Alexa ou MCP.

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

- **Vídeo (gravado no celular):** [GagaList no YouTube Shorts](https://youtube.com/shorts/-s8xaNOKgGY) — mostra o feedback háptico, as features de IA e o fluxo mobile.
- **Web app:** [gaga-list.vercel.app](https://gaga-list.vercel.app) (URL de produção usada na configuração da skill Alexa em [docs/ALEXA_SKILL_DOCUMENTATION.md](docs/ALEXA_SKILL_DOCUMENTATION.md)). Após a landing page é preciso fazer login.

## Sobre / Problema

O GagaList nasceu de uma necessidade real: ajudar a mim e minha esposa a fazermos compras de forma mais rápida e organizada. Usar o WhatsApp para isso significava itens duplicados, mensagens perdidas e ninguém sabendo o que já tinha sido comprado.

O GagaList mantém uma lista compartilhada por compra, mostra quem está no mercado e onde, e permite preencher a lista por foto, voz ou uma conversa rápida com a assistente, em vez de digitar item por item. É um PWA mobile-first feito para o dia a dia, com layout desktop e um painel administrativo.

## Funcionalidades

**Listas e colaboração**
- Criar, editar e excluir listas com soft delete, lixeira e restauração (`/app/trash`, `deleted_at` + função SQL que apaga listas com mais de 30 dias).
- Itens completos: quantidade, unidade, categoria, preço, observações, quem marcou e quando; totais por lista.
- Compartilhar lista por QR Code ou link de convite (tokens de 24 h resgatados pela RPC `join_list_via_token`) ou por convite por e-mail.
- Chat por lista com Supabase Realtime (`postgres_changes` em `list_messages`).
- Radar "Cadê Tu?": localização dos colaboradores em tempo real num mapa Leaflet via Supabase Realtime Presence, mais um "cutucão" (broadcast).
- Notificações Web Push (VAPID + `web-push`) quando um colaborador te cutuca ou o app está fechado.

**IA (paga com "grãos", o crédito do app)**
- **Foto → lista (OCR):** listas manuscritas ou impressas viram itens estruturados com título sugerido.
- **Voz → lista:** o áudio gravado vai para o Gemini, que transcreve e extrai os itens numa única chamada.
- **Visão de produto:** identifica um produto por foto (nome, marca, categoria, sugestões de uso).
- **Receitas:** gera receitas a partir da lista ou de um item, salva no "Meu Livro" e transforma a receita de volta em lista (deep link `/app/recipes?items=a,b`).
- **Agente conversacional:** assistente de chat que lê e altera suas listas por 9 tools (`get_lists`, `add_items`, `set_items_purchased`, ...). Gemini é o modelo principal; OpenAI é o fallback automático.
- **Modo voz ao vivo:** conversa por voz em tempo real com o Gemini Live, cobrada por minuto.

**Integrações**
- **Skill Alexa (pt-BR):** uma única intent de texto livre; o `gpt-4o-mini` converte a frase numa ação tipada, o resultado é aplicado com a sessão do usuário (RLS) e a Alexa fala só o que realmente aconteceu. Inclui verificação de assinatura das requisições e vínculo de conta via OAuth.
- **Servidor MCP:** um Cloudflare Worker que expõe tools de listas para clientes MCP (ex.: Claude), autenticado por tokens pessoais `gl_live_...` guardados apenas como hash SHA-256. Os tokens são criados em `/app/developer`.

**Monetização e admin**
- Pacotes de grãos vendidos via Stripe Checkout; um webhook assinado credita os grãos após o pagamento.
- Bônus de indicação: um trigger no banco recompensa quem convidou quando o e-mail convidado se cadastra.
- Back office `/admin` (guard `requireAdmin()` no servidor): usuários, uso e custo estimado de IA por modelo/feature, receita, curadoria de produtos para o catálogo global.

## Stack

| Camada | Tecnologia | Por quê |
|---|---|---|
| Framework | Next.js 15 (App Router), React 19, TypeScript | Route handlers mantêm chaves de API e lógica de créditos no servidor; um só código para UI e API |
| Estilo | Tailwind CSS 4 (tokens `@theme` em `app/globals.css`), Framer Motion, Vaul | Design system escuro "Obsidian", animações com mola e bottom sheets com sensação nativa |
| Estado de servidor | TanStack Query 5 | Cache, updates otimistas com rollback, polling de 5 s para itens da lista |
| Backend / BD | Supabase (Postgres, Auth, Realtime, Storage) com RLS | A autorização mora no banco, então app, agente e Alexa compartilham as mesmas regras |
| IA | Google Gemini (`@google/generative-ai`, `@google/genai` para o Live), OpenAI (`gpt-4o-mini`) | Um provedor para visão, áudio e texto; OpenAI como fallback do agente e no parsing de baixa latência da Alexa |
| Validação | Zod | Corpos de requisição e saída estruturada do LLM (schema de intent da Alexa) |
| Pagamentos | Stripe Checkout + webhook | Grãos só são creditados após um evento `checkout.session.completed` assinado |
| PWA / Push | `@ducanh2912/next-pwa`, service worker próprio (`worker/index.ts`), `web-push` | App instalável e notificações em segundo plano |
| Mapas / QR | Leaflet + React Leaflet, `html5-qrcode`, `qrcode.react` | Radar de colaboradores e convites por QR |
| Gráficos | Recharts | Histórico de grãos e gráficos do admin |
| MCP | Cloudflare Workers + `@modelcontextprotocol/sdk` | Servidor Streamable HTTP stateless com deploy via GitHub Actions |
| Testes | Playwright | Fluxos E2E (login, dashboard, detalhe da lista, receitas) |

## Arquitetura

```mermaid
flowchart LR
    U["Usuário (PWA / navegador)"] --> N["App Next.js na Vercel"]
    A["Alexa"] --> N
    M["Cliente MCP"] --> W["Cloudflare Worker (MCP)"]
    N --> S[("Supabase: Postgres + Auth + Realtime + Storage")]
    W --> S
    U -. "Chat / presença em tempo real" .-> S
    N --> G["Google Gemini"]
    N --> O["OpenAI"]
    U -. "Voz ao vivo (token efêmero)" .-> G
    N --> P["Stripe"]
    P -- "webhook" --> N
```

Diagramas completos (componentes, fluxos de usuário, diagramas de sequência, modelo ER, trade-offs): [docs/architecture.pt-BR.md](docs/architecture.pt-BR.md).

## Como rodar

### Pré-requisitos
- Node.js 20+ e npm
- Um projeto Supabase (ou a Supabase CLI para desenvolvimento local)
- Uma chave da API Gemini para as features de IA (chave OpenAI opcional: fallback do agente e Alexa)
- Chaves Stripe só se quiser testar o checkout

### Instalação

```bash
git clone https://github.com/paulpessoa/gaga-list.git
cd gaga-list
npm install
cp .env.example .env.local   # depois preencha os valores
```

> Observação: [docs/REVISAO-2026-10.md](docs/REVISAO-2026-10.md) registra que o `package-lock.json` está fora de sincronia com o `package.json`, então use `npm install` e não `npm ci`.

### Banco de dados

Aplique o schema e as migrations de `supabase/` no seu projeto:

```bash
supabase link --project-ref <seu-project-ref>
supabase db push
```

Veja [docs/MIGRATIONS-GEMINI.md](docs/MIGRATIONS-GEMINI.md) para o passo a passo usado no projeto. Para acessar o `/admin`, defina `profiles.is_admin = true` para o seu usuário ([docs/admin/README.md](docs/admin/README.md)).

### Variáveis de ambiente

Somente nomes; veja `.env.example`. Nunca faça commit de valores reais.

| Variável | Obrigatória | Para quê |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Sim | Cliente Supabase (navegador e servidor) |
| `SUPABASE_SERVICE_ROLE_KEY` | Sim (servidor) | Métricas do admin e webhook do Stripe (ignora RLS, só no servidor) |
| `GEMINI_API_KEY` | Para IA | OCR, voz, visão, receitas, sugestões, agente, Live |
| `OPENAI_API_KEY` | Opcional | Fallback do agente e parsing de intents da Alexa |
| `GEMINI_AGENT_MODEL`, `OPENAI_AGENT_MODEL`, `GEMINI_LIVE_MODEL`, `GEMINI_LIVE_VOICE` | Opcional | Sobrescrever modelos / voz padrão |
| `APP_URL` | Opcional | URL base para redirects de auth e retorno do Stripe (fallback: origin da requisição) |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Para push | Web Push |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Para pagamentos | Stripe Checkout e webhook |
| `NEXT_PUBLIC_COST_*` (`RECIPE`, `OCR`, `VISION`, `VOICE`, `SUGGESTION`, `AGENT`, `LIVE_MINUTE`), `NEXT_PUBLIC_REFERRAL_BONUS` | Opcional | Custo em grãos por feature de IA (padrões em `services/settings.service.ts`) |
| `NEXT_PUBLIC_PLAN_BROTO_CENTS`, `NEXT_PUBLIC_PLAN_COLHEITA_CENTS`, `NEXT_PUBLIC_PLAN_FAZENDA_CENTS` | Opcional | Preço dos pacotes em centavos |
| `NEXT_PUBLIC_CLARITY_ID` | Opcional | Microsoft Clarity (só carrega se definida) |
| `ALEXA_SKILL_ID`, `ALEXA_CLIENT_ID`, `ALEXA_CLIENT_SECRET`, `ALEXA_REDIRECT_URIS` | Para Alexa | Verificação da skill e vínculo de conta (ver doc da Alexa) |
| `TEST_USER_EMAIL`, `TEST_USER_PASSWORD` | Para E2E | Conta de teste usada pelos specs do Playwright |

O worker MCP tem o próprio `gagalist-mcp-worker/.dev.vars.example` (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`).

### Rodar, build, lint, testes

```bash
npm run dev          # http://localhost:3000
npm run build        # build de produção (também gera o service worker)
npm run start        # serve o build
npm run lint         # ESLint (eslint-config-next)
npx playwright test  # E2E; sobe `npm run dev` automaticamente e lê o .env.local
```

Worker MCP:

```bash
cd gagalist-mcp-worker
npm install
cp .dev.vars.example .dev.vars
npx wrangler dev     # http://localhost:8787
```

## Estrutura do projeto

```text
app/
  page.tsx               Landing page + login (magic link / senha)
  app/                   PWA autenticado: listas, detalhe, mapa, receitas, pessoas, grãos, planos, perfil, developer
  admin/                 Back office (visão geral, usuários, IA, curadoria, configurações)
  api/                   Route handlers: lists, ai/*, alexa/*, auth/*, checkout, webhooks/stripe, push
  alexa/link/            Tela de login do vínculo aberta pelo app da Alexa
components/              UI por domínio (dashboard, lists, agent, navigation, admin, ui)
hooks/                   Hooks TanStack Query, presença, agente de voz, gravador de áudio, háptico
lib/
  agent/                 Loop do agente, tools, prompt, token do Gemini Live
  alexa/                 Verificação de requisição, helpers OAuth, formatação de fala
  admin/                 Guard requireAdmin, métricas, tabela de custo de IA
  supabase/              Clients de navegador, servidor e middleware
services/                Acesso a dados (listas, itens, produtos, configurações/preços)
supabase/                schema.sql, migrations, templates de e-mail do Auth
gagalist-mcp-worker/     Servidor MCP em Cloudflare Worker
worker/                  Código do service worker (push + clique na notificação)
alexa/                   Modelo de interação da Alexa (pt-BR)
tests/                   Specs E2E do Playwright
scripts/                 Scripts manuais para testar fluxos de IA e comportamento do banco
docs/                    Docs de produto, arquitetura, design system e operação
```

## Documentação

| Doc | Conteúdo |
|---|---|
| [docs/architecture.pt-BR.md](docs/architecture.pt-BR.md) | Contexto do sistema, fluxos de usuário, diagramas de sequência, modelo de dados, trade-offs |
| [docs/design-system.pt-BR.md](docs/design-system.pt-BR.md) | Tokens "Obsidian", tipografia, componentes, acessibilidade |
| [docs/product/BLUEPRINT.md](docs/product/BLUEPRINT.md) | Fluxograma de navegação / arquitetura de informação |
| [docs/product/VISION.md](docs/product/VISION.md) | Visão de produto, rotas e princípios de UX |
| [docs/ALEXA_SKILL_DOCUMENTATION.md](docs/ALEXA_SKILL_DOCUMENTATION.md) | Configuração e testes da skill Alexa |
| [docs/alexa-plano-melhorias.html](docs/alexa-plano-melhorias.html) | Plano de melhorias da skill Alexa |
| [docs/admin/README.md](docs/admin/README.md) | Painel admin, segurança e métricas |
| [gagalist-mcp-worker/README.md](gagalist-mcp-worker/README.md) | Tools do worker MCP, execução local e deploy |
| [docs/MIGRATIONS-GEMINI.md](docs/MIGRATIONS-GEMINI.md) | Como as migrations são aplicadas |
| [docs/REVISAO-2026-10.md](docs/REVISAO-2026-10.md) | Revisão de out/2026: layout, limpeza e dívida técnica pendente |
| [docs/BACKLOG.md](docs/BACKLOG.md), [TODO.md](TODO.md) | Backlog priorizado |
| [docs/JOURNAL.md](docs/JOURNAL.md), [docs/HEARTBEAT.md](docs/HEARTBEAT.md) | Diário de desenvolvimento e checkpoint do estado atual |
| [internacionalizar.md](internacionalizar.md) | Plano de i18n com next-intl |

Versões em inglês: [docs/architecture.md](docs/architecture.md), [docs/design-system.md](docs/design-system.md).

## Roadmap

A partir de [TODO.md](TODO.md), [docs/BACKLOG.md](docs/BACKLOG.md) e [docs/REVISAO-2026-10.md](docs/REVISAO-2026-10.md):

- [ ] Gamificação para ganhar grãos: check-in diário e recompensas por tarefas (o bônus de indicação já existe).
- [ ] Análise de gastos / dashboards de histórico de preços.
- [ ] Busca global entre listas.
- [ ] Monitoramento de erros (Sentry) e métricas de produto melhores (`last_seen_at`, funil, coortes).
- [ ] Mais testes: unitários (Vitest) e Playwright para os fluxos de IA.
- [ ] UX desktop: página da lista em duas colunas no `xl`, atalhos de teclado, estados de hover.
- [ ] Dívida técnica: trocar hex fixos por tokens do tema, remover dependências duplicadas, corrigir os erros de lint que travam o `next build`.
- [ ] Internacionalização (next-intl) — ver [internacionalizar.md](internacionalizar.md).

## Licença

Ainda não há arquivo de licença, então por padrão todos os direitos são reservados ao autor.

## Autor

**Paul Pessoa** — Frontend Engineer, Brasil

- GitHub: [@paulpessoa](https://github.com/paulpessoa)
- LinkedIn: [linkedin.com/in/paulmspessoa](https://linkedin.com/in/paulmspessoa)

O projeto foi construído com ferramentas assistidas por IA (Claude Code, Gemini CLI, Google Stitch para os tokens de design, Supabase MCP para o trabalho no banco).
