**English** | [Português](design-system.pt-BR.md)

# GagaList design system: "Obsidian" / "Electric Sophistication"

A dark-only, mobile-first visual language: near-black surfaces, a single neon-green brand color, glass panels and soft neon glows. Tokens live in [`app/globals.css`](../app/globals.css) as a Tailwind CSS 4 `@theme` block; the header comment says they were derived from a Google Stitch project. The admin area (`/admin`) intentionally uses a separate light palette (see section 9).

Sources: `app/globals.css`, `app/layout.tsx`, `public/manifest.json`, `components/ui/*`, `components/navigation/*`, `components/admin/*`, [docs/HEARTBEAT.md](HEARTBEAT.md), [docs/REVISAO-2026-10.md](REVISAO-2026-10.md).

## 1. Color tokens

### Brand

| Token | Value | Usage |
|---|---|---|
| `--color-brand-primary` | `#53E076` | Primary actions, active tab, focus borders, links, glow effects, text selection |
| `--color-brand-primary-dim` | `#1DB954` | Primary button fill, hover/pressed, gradient end |
| `--color-brand-primary-glow` | `rgba(83, 224, 118, 0.25)` | Neon glow shadows |
| `--color-brand-secondary` | `#00E5FF` | Electric blue, secondary interactive accents |
| `--color-brand-tertiary` | `#7D52FF` | Deep purple, tertiary accents |
| (hardcoded) | `#003914` | Dark green text on primary buttons (`bg-[#1DB954] text-[#003914]`) |

### Surfaces ("Obsidian scale")

| Token | Value | Usage |
|---|---|---|
| `--color-surface-base` | `#0e0e0e` | Level 0 canvas, desktop SideNav background |
| `--color-surface` | `#131313` | Level 1 default background, `theme-color`, PWA splash |
| `--color-surface-container-low` | `#1c1b1b` | Cards ("Gunmetal") |
| `--color-surface-container` | `#201f1f` | Cards, inputs (`.input-gaga`) |
| `--color-surface-container-high` | `#2a2a2a` | Hover |
| `--color-surface-container-highest` | `#353534` | Raised elements |
| `--color-surface-bright` | `#393939` | Brightest surface |

### Text, borders, states

| Token | Value | Usage |
|---|---|---|
| `--color-on-surface` | `#e5e2e1` | Primary text (body default) |
| `--color-on-surface-muted` | `#bccbb9` | Secondary text, placeholders |
| `--color-outline` | `#3d4a3d` | Borders, input borders, dividers |
| `--color-outline-muted` | `rgba(255, 255, 255, 0.06)` | Hairline borders |
| `--color-glass-bg` / `--color-glass-border` | `rgba(32, 31, 31, 0.72)` / `rgba(83, 224, 118, 0.10)` | `.glass-panel` |
| `--color-dark-glass-bg` / `--color-dark-glass-border` | `rgba(19, 19, 19, 0.80)` / `rgba(83, 224, 118, 0.08)` | Darker glass variant |
| `--color-error` | `#ffb4ab` | Error text |
| `--color-error-container` | `#93000a` | Error backgrounds |
| `--color-success` | `#53E076` | Success (same as brand) |

> In practice most components use the hex values directly (`bg-[#131313]`, `text-[#53E076]`; `#53E076` appears about 260 times in `app/` and `components/`) instead of the token utilities (`bg-surface`, `text-brand-primary`). Migrating to the tokens is listed as tech debt in [REVISAO-2026-10.md](REVISAO-2026-10.md).

## 2. Typography

- **Font:** Inter, loaded with `next/font/google` (`subsets: ["latin"]`, `display: "swap"`) and exposed as `--font-inter` on `<body>`.
- **Scale in use** (Tailwind defaults plus arbitrary sizes): `text-[8px]`–`text-[13px]` for labels, badges and tab captions; `text-xs` / `text-sm` for body; `text-lg` to `text-3xl` for page titles and numbers.
- **Weights:** heavy and expressive. `font-black` is the most used weight, followed by `font-bold`; `font-medium` / `font-semibold` for secondary text.
- **Label style:** small `uppercase` text with wide tracking (`tracking-widest`, `tracking-[0.2em]`) for section labels and metadata; `tracking-tight` for headings.
- **Gradient text:** `.text-brand-gradient` (`#e5e2e1` → `#bccbb9`).
- **Wordmark:** "Gaga" in on-surface + "List" in brand green, `font-black tracking-tight`.

## 3. Shape, elevation and effects

| Aspect | Values |
|---|---|
| Radius | Large and soft: `rounded-2xl` is the default for cards and buttons, `rounded-full` for avatars/pills/FAB, `rounded-xl` for smaller controls, `rounded-[2rem]`–`rounded-[3rem]` for sheets and hero cards |
| Shadows | `shadow-xl` / `shadow-2xl` for floating elements, `shadow-inner` for inset controls, colored `shadow-[#53E076]/..` for primary emphasis |
| Neon glow | `.neon-glow`, `.neon-glow-sm`, `.neon-pulse` (2.5 s pulse), `.tab-active-glow` (text-shadow + drop-shadow on the active tab) |
| Glass | `.glass-panel` (blur 20px), `.glass-premium` (blur 32px, inset highlight), plus `backdrop-blur-md/sm/xl` utilities |
| Card hover | `.card-hover`: border turns green, lifts 1px, extra shadow |
| Brand gradient | `.bg-brand-gradient` (`#53E076` → `#1DB954`, 135°) |

## 4. Motion

- **Keyframes** in `globals.css`: `pulse-neon`, `slide-up-spring` (cubic-bezier with overshoot), `fade-in-scale`, `glow-in`, `shake` (bell/notification icon). Utilities: `.animate-slide-up`, `.animate-fade-scale`, `.animate-glow-in`, `.animate-shake`.
- **Framer Motion** for page transitions (`PageTransition` in `components/ui/motion.tsx`: fade + 10px slide, 0.2 s) and list animations.
- **Vaul** bottom sheets for create list, create item, select list and recipe details, following the "native feeling" goal in [product/VISION.md](product/VISION.md).
- **Haptics:** `useHaptic()` maps `light | medium | heavy | success | warning | error` to Vibration API patterns.
- **Lottie** animation in the footer (`components/ui/lottie-footer.tsx`).

## 5. Layout and breakpoints

Tailwind 4 default breakpoints (`sm` 640, `md` 768, `lg` 1024, `xl` 1280).

| Viewport | Navigation (`components/navigation/*`) |
|---|---|
| `< md` (phone) | Floating bottom `TabBar` (`max-w-md`, `pb-6`) + contextual FAB ("Nova Lista" / "Novo Item"); body has `pb-20` to clear it |
| `md` – `lg` (tablet) | `SideNav` as a 80px icon rail (`w-20`) |
| `≥ lg` (desktop) | Full `SideNav` (`w-64`) with labels, contextual action button and secondary links (Grãos, Planos, Ajuda, Lixeira) |

Navigation items come from a single source (`components/navigation/nav-items.ts`) so the TabBar and SideNav never diverge. The viewport uses `viewportFit: "cover"` and `statusBarStyle: "black-translucent"` for edge-to-edge PWA display.

## 6. Dark mode

Dark only, by design. `color-scheme: dark` on `:root`, `className="dark"` on `<html>`, an inline script adds the class before hydration to avoid a flash, and `providers.tsx` intentionally does not sync with the system theme. A light theme experiment was rolled back ([HEARTBEAT.md](HEARTBEAT.md)). The `profiles.theme_preference` column exists but is not used to switch themes.

## 7. Iconography and imagery

- **Icons:** [lucide-react](https://lucide.dev/) everywhere (e.g. `LayoutGrid`, `UtensilsCrossed`, `Bell`, `Users`, `User`, `Zap`, `Crown`, `Trash2`).
- **App icon:** minimalist neon shopping bag (`public/icons/*`, plus generated Android/iOS/Windows store assets in `public/appstore-images/`).
- **Avatars:** Supabase Storage `avatars` bucket, Google OAuth avatars and `ui-avatars.com` fallbacks (allowed in `next.config.ts`).
- **Maps:** Leaflet tiles on the radar page.

## 8. Core components

| Component | File | Variants / notes |
|---|---|---|
| TabBar | `components/ui/tab-bar.tsx` | 5 primary tabs, active state with green glow + `aria-current="page"`, unread badge on Mensagens, optional FAB |
| SideNav | `components/navigation/side-nav.tsx` | Icon rail (`md`) vs. expanded (`lg`), primary action button, secondary links |
| Primary button | inline classes | `bg-[#1DB954] text-[#003914] font-black rounded-2xl` + `neon-glow-sm`, hover `bg-[#53E076]`; disabled state with feedback (see TODO.md) |
| Input | `.input-gaga` | Container surface, outline border, green focus ring `0 0 0 3px rgba(83,224,118,0.12)` |
| List card | `components/dashboard/list-card.tsx` | Progress, collaborator avatars, `.card-hover` |
| Bottom sheets | `create-list-modal`, `create-item-modal`, `select-list-drawer` | Vaul drawers; create list supports manual / photo / voice modes |
| Share modal | `components/lists/share-modal.tsx` | QR code (`qrcode.react`), invite link, e-mail invite |
| Scanners | `components/ui/qr-scanner.tsx`, `vision-scanner.tsx` | Camera-based QR and product recognition |
| AI credit modal | `components/ui/ai-credit-modal.tsx` | Opens on a 403 from an AI route ("Sua Energia IA Acabou!"), links to `/app/credits` and suggests the referral bonus |
| Agent chat | `components/agent/agent-chat.tsx` | Text chat + live voice mode with level meter |
| Skeleton | `components/ui/motion.tsx` | `animate-pulse` placeholder |
| Admin kit | `components/admin/admin-ui.tsx` | `PageHeader`, `PeriodFilter`, `Card`, `StatTile`, `BarList`, `EmptyState`, `TrendChart` (Recharts) |

## 9. Admin palette (light, dense)

`/admin` is visually separated from the app on purpose ([admin/README.md](admin/README.md)): light, dense, no neon.

| Value | Usage |
|---|---|
| `#f7f7f5` | Page background |
| `#ffffff` | Cards and sidebar |
| `#e4e3df` | Borders |
| `#0b0b0b` | Primary text, selected period pill |
| `#52514e` | Secondary text |
| `#8a8983` | Muted text, chart axis |
| `#2a78d6` / `#1d5fae` | Accent, active nav, chart series |
| `#ecebe7` | Chart grid |
| `#f0efec` | Hover background |

## 10. Accessibility notes

- Good: `aria-label` on the main navigation and icon-only buttons, `aria-current="page"` on active tabs, decorative elements marked `aria-hidden`, visible focus styles on inputs (`focus:ring-2`, green focus border), `lang="pt-BR"` on `<html>`.
- To improve (from the code and [REVISAO-2026-10.md](REVISAO-2026-10.md)):
  - The viewport sets `maximumScale: 1` and `userScalable: false`, which blocks pinch zoom.
  - Many labels use 8–10px text; on a dark background this is hard to read for low-vision users.
  - Muted text `#bccbb9` on `#131313` is readable, but small uppercase labels with wide tracking reduce legibility.
  - Card hover states and keyboard shortcuts are still missing on desktop.

## 11. Voice and tone

The UI is in Brazilian Portuguese, informal and friendly ("Você precisa de 3 grãos para escanear fotos."). AI credits use a farming metaphor: credits are **grãos** (grains), and the packs are **Semente** (free, 50 grains), **Broto**, **Colheita** and **Fazenda**. The assistant answers in short, practical sentences, and error messages suggest a next step ("Você pode continuar por texto.").
