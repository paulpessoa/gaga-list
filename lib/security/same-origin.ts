/**
 * Proteção contra CSRF nas rotas que usam o cookie de sessão.
 *
 * PORQUÊ: os cookies do Supabase usam SameSite=None, então um site de terceiros
 * conseguiria disparar um POST com a sessão da vítima. O navegador sempre manda
 * o header Origin nesses pedidos; se ele não for o nosso próprio host, recusamos.
 * Pedidos sem Origin (Stripe, Alexa, MCP, curl) não carregam cookie de vítima.
 */
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"])

/** Rotas que autenticam por assinatura ou token próprio, sem cookie. */
const TOKEN_ROUTES = ["/api/webhooks", "/api/mcp", "/api/alexa/token"]

const matches = (pathname: string, route: string) =>
  pathname === route || pathname.startsWith(`${route}/`)

export function isCrossSiteWrite(
  method: string,
  pathname: string,
  origin: string | null,
  host: string | null
): boolean {
  if (SAFE_METHODS.has(method.toUpperCase())) return false
  if (!pathname.startsWith("/api/")) return false
  if (TOKEN_ROUTES.some((route) => matches(pathname, route))) return false
  if (pathname === "/api/alexa") return false // a skill chama sem cookie
  if (!origin) return false

  try {
    return new URL(origin).host !== host
  } catch {
    return true // "null" (iframe sandbox, data:) conta como outro site
  }
}
