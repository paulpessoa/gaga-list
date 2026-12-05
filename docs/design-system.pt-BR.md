[English](design-system.md) | **Português**

# Design system do GagaList: "Obsidian" / "Electric Sophistication"

Uma linguagem visual mobile-first e somente escura: superfícies quase pretas, uma única cor de marca verde neon, painéis de vidro e brilhos neon suaves. Os tokens ficam em [`app/globals.css`](../app/globals.css) num bloco `@theme` do Tailwind CSS 4; o comentário do cabeçalho diz que foram derivados de um projeto no Google Stitch. A área admin (`/admin`) usa de propósito uma paleta clara separada (seção 9).

Fontes: `app/globals.css`, `app/layout.tsx`, `public/manifest.json`, `components/ui/*`, `components/navigation/*`, `components/admin/*`, [docs/HEARTBEAT.md](HEARTBEAT.md), [docs/REVISAO-2026-10.md](REVISAO-2026-10.md).

## 1. Tokens de cor

### Marca

| Token | Valor | Uso |
|---|---|---|
| `--color-brand-primary` | `#53E076` | Ações primárias, aba ativa, borda de foco, links, efeitos de brilho, seleção de texto |
| `--color-brand-primary-dim` | `#1DB954` | Preenchimento do botão primário, hover/pressed, fim do gradiente |
| `--color-brand-primary-glow` | `rgba(83, 224, 118, 0.25)` | Sombras de brilho neon |
| `--color-brand-secondary` | `#00E5FF` | Azul elétrico, acentos interativos secundários |
| `--color-brand-tertiary` | `#7D52FF` | Roxo profundo, acentos terciários |
| (fixo no código) | `#003914` | Texto verde escuro nos botões primários (`bg-[#1DB954] text-[#003914]`) |

### Superfícies ("escala Obsidian")

| Token | Valor | Uso |
|---|---|---|
| `--color-surface-base` | `#0e0e0e` | Nível 0 (canvas), fundo da SideNav no desktop |
| `--color-surface` | `#131313` | Nível 1, fundo padrão, `theme-color`, splash do PWA |
| `--color-surface-container-low` | `#1c1b1b` | Cards ("Gunmetal") |
| `--color-surface-container` | `#201f1f` | Cards, inputs (`.input-gaga`) |
| `--color-surface-container-high` | `#2a2a2a` | Hover |
| `--color-surface-container-highest` | `#353534` | Elementos elevados |
| `--color-surface-bright` | `#393939` | Superfície mais clara |

### Texto, bordas, estados

| Token | Valor | Uso |
|---|---|---|
| `--color-on-surface` | `#e5e2e1` | Texto principal (padrão do body) |
| `--color-on-surface-muted` | `#bccbb9` | Texto secundário, placeholders |
| `--color-outline` | `#3d4a3d` | Bordas, borda de inputs, divisores |
| `--color-outline-muted` | `rgba(255, 255, 255, 0.06)` | Bordas finíssimas |
| `--color-glass-bg` / `--color-glass-border` | `rgba(32, 31, 31, 0.72)` / `rgba(83, 224, 118, 0.10)` | `.glass-panel` |
| `--color-dark-glass-bg` / `--color-dark-glass-border` | `rgba(19, 19, 19, 0.80)` / `rgba(83, 224, 118, 0.08)` | Variante de vidro mais escura |
| `--color-error` | `#ffb4ab` | Texto de erro |
| `--color-error-container` | `#93000a` | Fundo de erro |
| `--color-success` | `#53E076` | Sucesso (igual à marca) |

> Na prática, a maioria dos componentes usa os hex direto (`bg-[#131313]`, `text-[#53E076]`; o `#53E076` aparece cerca de 260 vezes em `app/` e `components/`) em vez das utilities dos tokens (`bg-surface`, `text-brand-primary`). Migrar para os tokens está listado como dívida técnica em [REVISAO-2026-10.md](REVISAO-2026-10.md).

## 2. Tipografia

- **Fonte:** Inter, carregada com `next/font/google` (`subsets: ["latin"]`, `display: "swap"`) e exposta como `--font-inter` no `<body>`.
- **Escala em uso** (padrões do Tailwind + tamanhos arbitrários): `text-[8px]`–`text-[13px]` para labels, badges e legendas das abas; `text-xs` / `text-sm` para corpo; `text-lg` a `text-3xl` para títulos de página e números.
- **Pesos:** fortes e expressivos. `font-black` é o peso mais usado, seguido de `font-bold`; `font-medium` / `font-semibold` para texto secundário.
- **Estilo de label:** texto pequeno `uppercase` com tracking largo (`tracking-widest`, `tracking-[0.2em]`) para rótulos de seção e metadados; `tracking-tight` para títulos.
- **Texto com gradiente:** `.text-brand-gradient` (`#e5e2e1` → `#bccbb9`).
- **Logotipo:** "Gaga" na cor de texto + "List" no verde da marca, `font-black tracking-tight`.

## 3. Forma, elevação e efeitos

| Aspecto | Valores |
|---|---|
| Raio | Grande e suave: `rounded-2xl` é o padrão de cards e botões, `rounded-full` para avatares/pílulas/FAB, `rounded-xl` para controles menores, `rounded-[2rem]`–`rounded-[3rem]` para sheets e cards de destaque |
| Sombras | `shadow-xl` / `shadow-2xl` para elementos flutuantes, `shadow-inner` para controles embutidos, `shadow-[#53E076]/..` colorida para ênfase primária |
| Brilho neon | `.neon-glow`, `.neon-glow-sm`, `.neon-pulse` (pulso de 2,5 s), `.tab-active-glow` (text-shadow + drop-shadow na aba ativa) |
| Vidro | `.glass-panel` (blur 20px), `.glass-premium` (blur 32px, brilho interno), além de `backdrop-blur-md/sm/xl` |
| Hover de card | `.card-hover`: borda fica verde, sobe 1px, sombra extra |
| Gradiente da marca | `.bg-brand-gradient` (`#53E076` → `#1DB954`, 135°) |

## 4. Movimento

- **Keyframes** em `globals.css`: `pulse-neon`, `slide-up-spring` (cubic-bezier com overshoot), `fade-in-scale`, `glow-in`, `shake` (ícone de sino/aviso). Utilities: `.animate-slide-up`, `.animate-fade-scale`, `.animate-glow-in`, `.animate-shake`.
- **Framer Motion** para transição de páginas (`PageTransition` em `components/ui/motion.tsx`: fade + deslize de 10px, 0,2 s) e animações de listas.
- **Vaul** para bottom sheets de nova lista, novo item, seleção de lista e detalhes de receita, seguindo o objetivo de "sensação nativa" em [product/VISION.md](product/VISION.md).
- **Háptico:** `useHaptic()` mapeia `light | medium | heavy | success | warning | error` para padrões da Vibration API.
- **Lottie** no rodapé (`components/ui/lottie-footer.tsx`).

## 5. Layout e breakpoints

Breakpoints padrão do Tailwind 4 (`sm` 640, `md` 768, `lg` 1024, `xl` 1280).

| Viewport | Navegação (`components/navigation/*`) |
|---|---|
| `< md` (celular) | `TabBar` flutuante embaixo (`max-w-md`, `pb-6`) + FAB contextual ("Nova Lista" / "Novo Item"); o body tem `pb-20` para não ficar atrás dela |
| `md` – `lg` (tablet) | `SideNav` como trilho de ícones de 80px (`w-20`) |
| `≥ lg` (desktop) | `SideNav` completa (`w-64`) com rótulos, botão de ação contextual e links secundários (Grãos, Planos, Ajuda, Lixeira) |

Os itens de navegação vêm de uma fonte única (`components/navigation/nav-items.ts`), então TabBar e SideNav nunca divergem. O viewport usa `viewportFit: "cover"` e `statusBarStyle: "black-translucent"` para o PWA ocupar a tela toda.

## 6. Dark mode

Somente escuro, por design. `color-scheme: dark` no `:root`, `className="dark"` no `<html>`, um script inline adiciona a classe antes da hidratação para evitar flash, e o `providers.tsx` de propósito não sincroniza com o tema do sistema. Um experimento de tema claro foi revertido ([HEARTBEAT.md](HEARTBEAT.md)). A coluna `profiles.theme_preference` existe, mas não é usada para trocar de tema.

## 7. Iconografia e imagens

- **Ícones:** [lucide-react](https://lucide.dev/) em todo o app (ex.: `LayoutGrid`, `UtensilsCrossed`, `Bell`, `Users`, `User`, `Zap`, `Crown`, `Trash2`).
- **Ícone do app:** sacola de compras neon minimalista (`public/icons/*`, além dos assets de loja Android/iOS/Windows em `public/appstore-images/`).
- **Avatares:** bucket `avatars` do Supabase Storage, avatares do Google OAuth e fallback do `ui-avatars.com` (liberados em `next.config.ts`).
- **Mapas:** tiles do Leaflet na página do radar.

## 8. Componentes principais

| Componente | Arquivo | Variantes / notas |
|---|---|---|
| TabBar | `components/ui/tab-bar.tsx` | 5 abas principais, estado ativo com brilho verde + `aria-current="page"`, badge de não lidas em Mensagens, FAB opcional |
| SideNav | `components/navigation/side-nav.tsx` | Trilho de ícones (`md`) vs. expandida (`lg`), botão de ação primária, links secundários |
| Botão primário | classes inline | `bg-[#1DB954] text-[#003914] font-black rounded-2xl` + `neon-glow-sm`, hover `bg-[#53E076]`; estado desabilitado com feedback (ver TODO.md) |
| Input | `.input-gaga` | Superfície container, borda outline, anel de foco verde `0 0 0 3px rgba(83,224,118,0.12)` |
| Card de lista | `components/dashboard/list-card.tsx` | Barra de progresso, avatares dos colaboradores, `.card-hover` |
| Bottom sheets | `create-list-modal`, `create-item-modal`, `select-list-drawer` | Drawers Vaul; nova lista aceita modos manual / foto / voz |
| Modal de compartilhar | `components/lists/share-modal.tsx` | QR Code (`qrcode.react`), link de convite, convite por e-mail |
| Scanners | `components/ui/qr-scanner.tsx`, `vision-scanner.tsx` | QR e reconhecimento de produto pela câmera |
| Modal de grãos | `components/ui/ai-credit-modal.tsx` | Abre num 403 de rota de IA ("Sua Energia IA Acabou!"), leva para `/app/credits` e sugere o bônus de indicação |
| Chat do agente | `components/agent/agent-chat.tsx` | Chat por texto + modo voz ao vivo com medidor de nível |
| Skeleton | `components/ui/motion.tsx` | Placeholder com `animate-pulse` |
| Kit do admin | `components/admin/admin-ui.tsx` | `PageHeader`, `PeriodFilter`, `Card`, `StatTile`, `BarList`, `EmptyState`, `TrendChart` (Recharts) |

## 9. Paleta do admin (clara, densa)

O `/admin` é separado visualmente do app de propósito ([admin/README.md](admin/README.md)): claro, denso, sem neon.

| Valor | Uso |
|---|---|
| `#f7f7f5` | Fundo da página |
| `#ffffff` | Cards e barra lateral |
| `#e4e3df` | Bordas |
| `#0b0b0b` | Texto principal, pílula de período selecionada |
| `#52514e` | Texto secundário |
| `#8a8983` | Texto apagado, eixo dos gráficos |
| `#2a78d6` / `#1d5fae` | Acento, item ativo do menu, série dos gráficos |
| `#ecebe7` | Grade dos gráficos |
| `#f0efec` | Fundo de hover |

## 10. Acessibilidade

- Pontos positivos: `aria-label` na navegação principal e em botões só com ícone, `aria-current="page"` nas abas ativas, elementos decorativos com `aria-hidden`, foco visível nos inputs (`focus:ring-2`, borda verde), `lang="pt-BR"` no `<html>`.
- A melhorar (pelo código e por [REVISAO-2026-10.md](REVISAO-2026-10.md)):
  - O viewport define `maximumScale: 1` e `userScalable: false`, o que bloqueia o zoom por pinça.
  - Muitos rótulos usam texto de 8–10px; sobre fundo escuro isso é difícil para quem tem baixa visão.
  - O texto secundário `#bccbb9` sobre `#131313` é legível, mas rótulos pequenos em caixa alta com tracking largo reduzem a legibilidade.
  - Ainda faltam estados de hover nos cards e atalhos de teclado no desktop.

## 11. Voz e tom

A interface é em português do Brasil, informal e amigável ("Você precisa de 3 grãos para escanear fotos."). Os créditos de IA usam uma metáfora agrícola: os créditos são **grãos**, e os pacotes são **Semente** (grátis, 50 grãos), **Broto**, **Colheita** e **Fazenda**. A assistente responde com frases curtas e práticas, e as mensagens de erro sugerem um próximo passo ("Você pode continuar por texto.").
