import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ListsService, CollaboratorServiceError } from '@/services/lists.service';
import { createClient } from '@/lib/supabase/server';

/**
 * Corpo do POST. Um e-mail por requisição; `invite: true` dispara o convite
 * oficial (e-mail do Supabase Auth) para quem ainda não tem conta.
 * O e-mail é normalizado (trim + minúsculas) porque o Supabase Auth guarda
 * e-mails em minúsculas e a UNIQUE (list_id, email) dos convites compara texto.
 */
const postBodySchema = z.object({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email('E-mail inválido')),
  invite: z.boolean().optional(),
});

/**
 * Lista dono, colaboradores e convites pendentes. Só para quem tem acesso à lista
 * (a checagem fica no ListsService, com o client da sessão).
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ listId: string }> }
) {
  try {
    const { listId } = await params;
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    }

    const collaborators = await ListsService.getCollaborators(supabase, listId, user.id);
    return NextResponse.json({ data: collaborators });
  } catch (error: unknown) {
    if (error instanceof CollaboratorServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error(`Erro na rota GET /api/lists/[listId]/collaborators:`, error);
    return NextResponse.json(
      { error: 'Erro interno ao buscar colaboradores' },
      { status: 500 }
    );
  }
}

/**
 * Adiciona um colaborador que já tem conta ou, com `invite: true`, convida por
 * e-mail quem ainda não tem. Exige sessão e acesso à lista (dono ou colaborador,
 * como no share-modal); a checagem de acesso fica no ListsService.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ listId: string }> }
) {
  try {
    const { listId } = await params;
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    }

    const rawBody: unknown = await request.json().catch(() => null);
    const parsed = postBodySchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json({ error: 'Informe um e-mail válido do colaborador' }, { status: 400 });
    }

    const { email, invite } = parsed.data;

    if (invite === true) {
      const inviteData = await ListsService.inviteUser(supabase, listId, email, user.id);
      return NextResponse.json({ data: inviteData, message: 'Convite enviado' }, { status: 200 });
    }

    const newCollaborator = await ListsService.addCollaborator(supabase, listId, email, user.id);

    return NextResponse.json({ data: newCollaborator }, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof CollaboratorServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error(`Erro na rota POST /api/lists/[listId]/collaborators:`, error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Erro interno ao adicionar colaborador' },
      { status: 500 }
    );
  }
}
