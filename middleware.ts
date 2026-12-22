import { NextResponse, type NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/middleware'
import { isCrossSiteWrite } from '@/lib/security/same-origin'

export async function middleware(request: NextRequest) {
  const crossSite = isCrossSiteWrite(
    request.method,
    request.nextUrl.pathname,
    request.headers.get('origin'),
    request.headers.get('x-forwarded-host') ?? request.headers.get('host')
  )
  if (crossSite) {
    return NextResponse.json({ error: 'Origem não permitida' }, { status: 403 })
  }

  return await updateSession(request)
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * Feel free to modify this pattern to include more paths.
     */
    '/((?!_next/static|_next/image|favicon.ico|manifest\\.json|sw\\.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|json|js)$).*)',
  ],
}
