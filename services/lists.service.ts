// services/lists.service.ts
import { supabaseServerClient } from '@/lib/supabase/server';
import { List, InsertList } from '@/types';

/**
 * Limite de convites pendentes por lista.
 * Por quê: cada convite dispara um e-mail do Supabase Auth. Sem teto, uma conta
 * com acesso a uma lista poderia usar o app para mandar e-mails em massa.
 */
export const MAX_PENDING_INVITES_PER_LIST = 20;

/**
 * Erro de regra de negócio da gestão de colaboradores, com o status HTTP que a
 * rota deve devolver. Assim a rota não precisa adivinhar o status pelo texto.
 */
export class CollaboratorServiceError extends Error {
  constructor(message: string, readonly status: 403 | 404 | 409 | 429) {
    super(message);
    this.name = 'CollaboratorServiceError';
  }
}

/**
 * Confirma que o usuário logado enxerga a lista (dono ou colaborador).
 *
 * Por quê: as operações de colaboradores usam o client service_role (que ignora
 * RLS) para buscar perfil por e-mail, gravar convites e remover membros. Antes de
 * qualquer uma delas, a pertença à lista é conferida com o client da sessão do
 * usuário, então quem decide se a lista é visível é a RLS de `lists`
 * ("Lists: Owner access" e "Lists: Collab read").
 *
 * @param supabase client da sessão do usuário (createClient), nunca o service_role
 * @param listId lista alvo
 * @param userId id do usuário já verificado por supabase.auth.getUser()
 * @returns `{ isOwner }` quando o usuário tem acesso
 * @throws CollaboratorServiceError 404 quando a lista não existe ou não é visível
 */
async function assertListAccess(
  supabase: any,
  listId: string,
  userId: string
): Promise<{ isOwner: boolean }> {
  const { data: list, error } = await supabase
    .from('lists')
    .select('id, owner_id')
    .eq('id', listId)
    .maybeSingle();

  // 404 em vez de 403 para não revelar se a lista existe.
  if (error || !list) {
    throw new CollaboratorServiceError('Lista não encontrada', 404);
  }

  return { isOwner: list.owner_id === userId };
}

/**
 * Serviço para gerenciamento de Listas de Compras.
 * Toda a lógica de comunicação com o banco de dados fica isolada aqui.
 */
export const ListsService = {
  /**
   * Busca todas as listas de um usuário (como dono ou colaborador).
   * @param userId ID do usuário autenticado
   */
  async getUserLists(supabase: any): Promise<(List & { items?: { is_purchased: boolean }[], list_collaborators?: { profiles: { avatar_url: string | null, full_name: string | null } }[] })[]> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];

    // Busca listas ativas (deleted_at is null) onde o usuário tem acesso
    // Inclui itens e colaboradores para o dashboard
    const { data: lists, error } = await supabase
      .from('lists')
      .select('*, items(is_purchased), list_collaborators(profiles(avatar_url, full_name))')
      .is('deleted_at', null)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Erro ao buscar listas:', error.message);
      return [];
    }

    return lists || [];
  },

  /**
   * Busca listas na lixeira (deleted_at is not null).
   */
  async getTrashLists(supabase: any): Promise<(List & { items?: { is_purchased: boolean }[] })[]> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];

    const { data: lists, error } = await supabase
      .from('lists')
      .select('*, items(is_purchased)')
      .not('deleted_at', 'is', null)
      .order('deleted_at', { ascending: false });

    if (error) {
      console.error('Erro ao buscar lixeira:', error.message);
      return [];
    }

    return lists || [];
  },

  /**
   * Cria uma nova lista de compras.
   * @param listData Dados da lista a ser criada
   */
  async createList(supabase: any, listData: InsertList): Promise<List> {
    const { data, error } = await supabase
      .from('lists')
      .insert(listData as any)
      .select()
      .single();

    if (error) throw new Error(`Erro ao criar lista: ${error.message}`);
    return data as List;
  },

  /**
   * Cria uma lista e seus itens iniciais em uma operação encadeada.
   */
  async createListWithItems(supabase: any, listData: InsertList, items: any[]): Promise<List> {
    // 1. Criar a lista
    const newList = await this.createList(supabase, listData);

    // 2. Se houver itens, inserir todos
    if (items && items.length > 0) {
      const itemsToInsert = items.map(item => ({
        list_id: newList.id,
        name: item.name,
        quantity: parseFloat(item.quantity) || 1,
        unit: item.unit || null,
        category: item.category || null,
        price: item.price || 0,
        notes: item.notes || null,
        added_by: listData.owner_id
      }));

      const { error: itemsError } = await supabase
        .from('items')
        .insert(itemsToInsert);

      if (itemsError) {
        console.error('Erro ao inserir itens iniciais:', itemsError);
        // Nota: Em um sistema crítico usaríamos transações reais, 
        // mas aqui o retorno da lista já ajuda o usuário a tentar novamente.
      }
    }

    return newList;
  },

  async updateList(supabase: any, listId: string, updates: Partial<List>): Promise<List> {
    const { data, error } = await supabase
      .from('lists')
      // @ts-ignore
      .update(updates)
      .eq('id', listId)
      .select()
      .single();

    if (error) throw new Error(`Erro ao atualizar lista: ${error.message}`);
    return data as List;
  },

  async deleteList(supabase: any, listId: string): Promise<void> {
    const { error } = await supabase
      .from('lists')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', listId);

    if (error) throw new Error(`Erro ao deletar lista: ${error.message}`);
  },

  async restoreList(supabase: any, listId: string): Promise<void> {
    const { error } = await supabase
      .from('lists')
      .update({ deleted_at: null })
      .eq('id', listId);

    if (error) throw new Error(`Erro ao restaurar lista: ${error.message}`);
  },

  /**
   * Lista dono, colaboradores e convites pendentes de uma lista.
   * Os convites pendentes vêm pelo service_role (a RLS de pending_invitations só
   * mostra ao dono), por isso o acesso à lista é conferido antes.
   */
  async getCollaborators(supabase: any, listId: string, userId: string) {
    await assertListAccess(supabase, listId, userId);

    // 1. Buscar a lista para identificar o dono
    const { data: listInfo, error: listError } = await supabase
      .from('lists')
      .select('owner_id, profiles!owner_id (id, email, full_name, avatar_url, phone)')
      .eq('id', listId)
      .single();

    if (listError) {
      console.error('Erro ao buscar info da lista:', listError.message);
    }

    // 2. Buscar colaboradores reais
    const { data: realCollaborators, error: realError } = await supabase
      .from('list_collaborators')
      .select(`
        user_id,
        role,
        profiles (
          id,
          email,
          full_name,
          avatar_url,
          phone
        )
      `)
      .eq('list_id', listId);

    if (realError) {
      console.error('Erro ao buscar colaboradores reais:', realError.message);
    }

    // 3. Buscar convites pendentes
    const { data: pendingInvites, error: pendingError } = await supabaseServerClient
      .from('pending_invitations')
      .select('email, invited_by')
      .eq('list_id', listId);

    // Formatar o dono como um colaborador ativo
    const ownerAsCollab = listInfo ? [{
      user_id: listInfo.owner_id,
      role: 'owner',
      status: 'active',
      profiles: listInfo.profiles
    }] : [];

    const formattedReal = (realCollaborators || []).map((collab: any) => ({
      ...collab,
      status: 'active'
    }));

    const formattedPending = (pendingInvites || []).map((invite: any) => ({
      role: 'editor',
      status: 'pending',
      profiles: {
        id: `pending-${invite.email}`,
        email: invite.email,
        full_name: 'Pendente',
        avatar_url: null
      }
    }));

    // Retorna Dono + Colaboradores Reais + Convites
    return [...ownerAsCollab, ...formattedReal, ...formattedPending];
  },

  /**
   * Adiciona como editor um usuário que já tem conta.
   * Dono e colaboradores podem adicionar (crescimento viral, ver migration
   * 20260321153000_viral_sharing_fix.sql); o acesso à lista é conferido antes.
   *
   * @param supabase client da sessão do usuário
   * @param listId lista alvo
   * @param email e-mail já validado e normalizado pela rota
   * @param userId id do usuário logado, já verificado
   */
  async addCollaborator(supabase: any, listId: string, email: string, userId: string) {
    await assertListAccess(supabase, listId, userId);

    // Busca por e-mail precisa do service_role: a RLS de profiles só mostra
    // colegas de lista, e o convidado ainda não é colega.
    const { data: profiles, error: profileError } = await supabaseServerClient
      .from('profiles')
      .select('id')
      .eq('email', email)
      .single();

    if (profileError || !profiles) {
      throw new CollaboratorServiceError('USUARIO_NAO_ENCONTRADO', 404);
    }

    const { data, error } = await supabaseServerClient
      .from('list_collaborators')
      .insert({
        list_id: listId,
        user_id: (profiles as any).id,
        role: 'editor'
      } as any)
      .select()
      .single();

    if (error) {
      if (error.code === '23505') {
        throw new CollaboratorServiceError('Este usuário já é colaborador desta lista', 409);
      }
      throw new Error(`Erro ao adicionar colaborador: ${error.message}`);
    }

    return data;
  },

  /**
   * Envia um convite oficial do Supabase Auth para quem ainda não tem conta e
   * registra o convite pendente (o trigger de referral vincula a pessoa à lista
   * quando ela cria a conta).
   *
   * Por quê da ordem: o convite pendente é gravado antes do e-mail. Assim um
   * convite repetido para o mesmo e-mail cai na UNIQUE (list_id, email) e não
   * dispara outro e-mail; se o envio falhar, o registro é desfeito.
   *
   * @param supabase client da sessão do usuário (para conferir acesso via RLS)
   * @param listId lista alvo
   * @param email e-mail já validado e normalizado pela rota
   * @param invitedBy id do usuário logado, já verificado; vai para invited_by
   */
  async inviteUser(supabase: any, listId: string, email: string, invitedBy: string) {
    await assertListAccess(supabase, listId, invitedBy);

    // Teto de convites pendentes por lista (proteção contra envio em massa).
    const { count, error: countError } = await supabaseServerClient
      .from('pending_invitations')
      .select('id', { count: 'exact', head: true })
      .eq('list_id', listId);

    if (countError) {
      throw new Error(`Erro ao verificar convites pendentes: ${countError.message}`);
    }
    if ((count ?? 0) >= MAX_PENDING_INVITES_PER_LIST) {
      throw new CollaboratorServiceError(
        `Esta lista já tem ${MAX_PENDING_INVITES_PER_LIST} convites pendentes. Remova algum antes de convidar outra pessoa.`,
        429
      );
    }

    // 1. Registrar o convite pendente. service_role porque a RLS de
    // pending_invitations só deixa o dono gravar, e colaboradores também convidam.
    const { error: pendingError } = await supabaseServerClient
      .from('pending_invitations')
      .insert({
        list_id: listId,
        email,
        invited_by: invitedBy
      } as any);

    if (pendingError) {
      if (pendingError.code === '23505') {
        throw new CollaboratorServiceError('Já existe um convite pendente para este e-mail nesta lista', 409);
      }
      throw new Error(`Erro ao registrar convite pendente: ${pendingError.message}`);
    }

    // 2. Enviar o convite oficial via Auth
    const { data: inviteData, error: inviteError } = await supabaseServerClient.auth.admin.inviteUserByEmail(email);

    if (inviteError) {
      // Desfaz o pendente para a pessoa poder tentar de novo.
      await supabaseServerClient
        .from('pending_invitations')
        .delete()
        .eq('list_id', listId)
        .eq('email', email);
      throw new Error(`Erro ao enviar convite: ${inviteError.message}`);
    }

    return inviteData;
  },

  /**
   * Remove um colaborador ou um convite pendente (`pending-<email>`).
   *
   * Regras (as mesmas da policy "Collab: Delete self or owner delete any" e do
   * share-modal, que só mostra o botão de remover para o dono):
   * - o dono remove qualquer colaborador e qualquer convite pendente;
   * - um colaborador só pode remover a si mesmo (sair da lista).
   *
   * @param supabase client da sessão do usuário
   * @param listId lista alvo
   * @param targetUserId colaborador a remover, ou `pending-<email>`
   * @param userId id do usuário logado, já verificado
   */
  async removeCollaborator(supabase: any, listId: string, targetUserId: string, userId: string) {
    const { isOwner } = await assertListAccess(supabase, listId, userId);

    if (targetUserId.startsWith('pending-')) {
      if (!isOwner) {
        throw new CollaboratorServiceError('Apenas o dono da lista pode cancelar convites', 403);
      }

      const email = targetUserId.replace('pending-', '');
      const { error } = await supabaseServerClient
        .from('pending_invitations')
        .delete()
        .eq('list_id', listId)
        .eq('email', email);

      if (error) throw new Error(`Erro ao remover convite pendente: ${error.message}`);
      return true;
    }

    if (!isOwner && targetUserId !== userId) {
      throw new CollaboratorServiceError('Apenas o dono da lista pode remover outros membros', 403);
    }

    const { error } = await supabaseServerClient
      .from('list_collaborators')
      .delete()
      .eq('list_id', listId)
      .eq('user_id', targetUserId);

    if (error) {
      throw new Error(`Erro ao remover colaborador: ${error.message}`);
    }

    return true;
  }
};
