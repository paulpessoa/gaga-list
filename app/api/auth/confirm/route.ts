import { type EmailOtpType } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const token_hash = searchParams.get('token_hash');
  const type = searchParams.get('type') as EmailOtpType | null;
  const code = searchParams.get('code');
  // Só caminho interno: "//site.com" e "/\\site.com" seriam lidos como outro domínio.
  const requestedNext = searchParams.get('next') ?? '/app';
  const next =
    requestedNext.startsWith('/') && !requestedNext.startsWith('//') && !requestedNext.startsWith('/\\')
      ? requestedNext
      : '/app';

  const supabase = await createClient();

  if (token_hash && type) {
    const { error } = await supabase.auth.verifyOtp({
      type,
      token_hash,
    });
    
    if (!error) {
      return NextResponse.redirect(new URL(next, request.url));
    }
  }

  // Suporte para PKCE Flow (parâmetro 'code')
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(new URL(next, request.url));
    }
  }

  // Retorna o usuário para uma página de erro
  return NextResponse.redirect(new URL('/?error=auth-validation-failed', request.url));
}
