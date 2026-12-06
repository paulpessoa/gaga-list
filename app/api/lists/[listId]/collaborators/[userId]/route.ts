import { NextResponse } from 'next/server';
import { ListsService, CollaboratorServiceError } from '@/services/lists.service';
import { createClient } from '@/lib/supabase/server';

/**
 * Remove um colaborador ou cancela um convite pendente (`pending-<email>`).
 * O dono remove qualquer um; colaborador só remove a si mesmo (sair da lista).
 * As regras ficam no ListsService, que confere o acesso com o client da sessão.
 */
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ listId: string; userId: string }> }
) {
  try {
    const { listId, userId } = await params;
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    }

    await ListsService.removeCollaborator(supabase, listId, userId, user.id);

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    if (error instanceof CollaboratorServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error(`Erro na rota DELETE /api/lists/[listId]/collaborators/[userId]:`, error);
    return NextResponse.json(
      { error: 'Erro interno ao remover colaborador' },
      { status: 500 }
    );
  }
}
