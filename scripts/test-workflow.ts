import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { requireTestCredentials } from './test-credentials';

dotenv.config({ path: '.env.local' });

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const { email: TEST_EMAIL, password: TEST_PASSWORD } = requireTestCredentials();
// E-mail convidado no teste de colaboração; use um endereço seu ou fictício.
const INVITE_EMAIL = process.env.TEST_INVITE_EMAIL ?? 'convidado@example.com';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

async function runTests() {
  console.log('🚀 Iniciando testes de fluxo...');

  // 1. Autenticação
  console.log('\n🔐 Teste 1: Autenticação');
  const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
    email: TEST_EMAIL,
    password: TEST_PASSWORD,
  });

  if (authError) {
    console.error('❌ Erro na autenticação:', authError.message);
    return;
  }
  console.log('✅ Autenticado como:', authData.user?.email);

  // 2. Criar uma Lista
  console.log('\n📝 Teste 2: Criar uma lista');
  const listTitle = `Lista de Teste ${new Date().toLocaleTimeString()}`;
  const { data: listData, error: listError } = await supabase
    .from('lists')
    .insert({
      owner_id: authData.user?.id,
      title: listTitle,
      description: 'Criada via script de teste',
      color_theme: 'emerald',
      icon: '🛒'
    })
    .select()
    .single();

  if (listError) {
    console.error('❌ Erro ao criar lista:', listError.message);
    return;
  }
  const listId = listData.id;
  console.log('✅ Lista criada:', listData.title, `(ID: ${listId})`);

  // 3. Criar um Item na Lista
  console.log('\n🍎 Teste 3: Criar um item na lista');
  const { data: itemData, error: itemError } = await supabase
    .from('items')
    .insert({
      list_id: listId,
      added_by: authData.user?.id,
      name: 'Item de Teste',
      quantity: 1,
      unit: 'un',
      category: 'Teste'
    })
    .select()
    .single();

  if (itemError) {
    console.error('❌ Erro ao criar item:', itemError.message);
    return;
  }
  console.log('✅ Item criado:', itemData.name, `(Quantidade: ${itemData.quantity})`);

  // 4. Convidar Colaborador
  console.log(`\n📧 Teste 4: Convidar colaborador (${INVITE_EMAIL})`);
  
  // Primeiro tentamos ver se o perfil existe
  const { data: profileData } = await supabase
    .from('profiles')
    .select('id')
    .eq('email', INVITE_EMAIL)
    .maybeSingle();

  if (profileData) {
    // Se o usuário existe, adicionamos diretamente como colaborador
    const { error: collabError } = await supabase
      .from('list_collaborators')
      .insert({
        list_id: listId,
        user_id: profileData.id,
        role: 'editor'
      });

    if (collabError) {
      if (collabError.code === '23505') {
        console.log('ℹ️ O usuário já é um colaborador desta lista.');
      } else {
        console.error('❌ Erro ao adicionar colaborador:', collabError.message);
      }
    } else {
      console.log('✅ Colaborador adicionado com sucesso!');
    }
  } else {
    // Se o usuário não existe, registramos convite pendente
    console.log('ℹ️ Usuário não encontrado no sistema. Registrando convite pendente...');
    const { error: pendingError } = await supabase
      .from('pending_invitations')
      .insert({
        list_id: listId,
        email: INVITE_EMAIL,
        invited_by: authData.user?.id
      });

    if (pendingError) {
      if (pendingError.code === '23505') {
        console.log('ℹ️ Convite pendente já existe para este e-mail.');
      } else {
        console.error('❌ Erro ao registrar convite pendente:', pendingError.message);
      }
    } else {
      console.log(`✅ Convite pendente registrado para ${INVITE_EMAIL}`);
    }
  }

  console.log('\n✨ Todos os testes concluídos!');
}

runTests();
