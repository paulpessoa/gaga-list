# Progresso das correções: gaga-list (20/12/2026)

Estado em 20/12/2026, depois do push e do teste do chat. Um commit por correção. Sem subagentes (disco).

## Feito, enviado e no ar (push até 99ca6e3, deploy verde na Vercel)
| Item | Commit | Observação |
|---|---|---|
| C1 convite aberto | SQL aplicado por você | |
| C1 validade máxima de 24h do token | 9aba311 | SQL aplicado (você informou) |
| C2 mapa XSS + A4 .mcp.json | ca08760 | |
| A2 canais realtime privados | d18b6f0 | SQL aplicado (você informou). Testado com 1 conta, ver abaixo |
| Política de colaboradores | 22f4df6 | SQL aplicado, 3 regras conferidas |
| Avatar UPDATE (baixo) | 24c0f11 | SQL aplicado, regra conferida |
| A6 foto não mostra itens | 659b673 | |
| A9 voz perde quantidade | ddac7ce | |
| A9 modal sem grãos atrás do chat | 7a78ae4 | |
| A3 débito atômico das 6 rotas de IA | 51e2cb0 | só código, usa chargeCredits que já existia |
| M4 redirecionamento aberto | 1d81e5d | |
| M3 Stripe idempotência | 3570141 | SQL do índice único aplicado (você informou) |
| A9 chat 50 mais recentes | c79b84b | |
| A9 câmera reinicia | 5aaef20 | |
| A9 GPS duplicado | 3a80b8f | |
| A9 grava a cada tecla | 18260ff | |
| M6 zoom liberado | 8d1bd3c | |
| A9 teclado e leitor de tela | 62302b2 | |
| A7 cota dos planos | b737838 | |
| A9 Offline First + reloadOnOnline | 17385f7 | |
| M8 falhas silenciosas dos itens | 5e967a7 | |
| Workflow permissions | 661da7b | |
| QR ícone | a8e9632 | |
| Cabeçalhos de segurança | fec514b | |
| Push só endpoints conhecidos | 0f23ac1 | |
| M7 dark: segue a classe | f295d0b | |
| M13 login erro verde + markdown | 20b8ca6 | |
| Build da Vercel quebrado por lint | 99ca6e3 | o deploy de 20b8ca6 falhou por causa do DebouncedInput; corrigido e no ar |

## Testes feitos em produção (conta do Paul, uma conta só)
- Código novo carregado no navegador: canal do chat com private true, histórico das 50 mais recentes.
- Chat abre sem erro no console. Avatar de presença aparece no topo da lista (canal de presença privado funcionando).
- Mensagem enviada numa lista de teste ("TESTE chat (apagar)") apareceu na hora. O chat só mostra a mensagem quando o canal entrega, então o canal privado recebe.
- A lista de teste está na lixeira e some sozinha em 19/01/2027. Decisão do Paul: deixar como está.

## Falta testar (precisa de uma segunda conta, em janela anônima)
1. Colega da lista recebe a mensagem na hora.
2. Aviso na caixa de entrada do colega (broadcast em user_inbox) e a cutucada.
3. Conta de fora da lista não recebe nada nem entra no canal.
4. Compra de teste no Stripe e reenvio do evento pelo painel: o saldo não pode subir duas vezes.
5. IA: conta sem grãos vê o aviso na frente do chat; duas chamadas ao mesmo tempo não cobram errado.
6. Lista: digitar devagar em quantidade, categoria e observação e conferir que salva; foto da câmera mostra a prévia dos itens.
7. Login com senha errada mostra a mensagem em vermelho e em português.

Depois dos itens 1 a 3: desligar "Allow public access" em Realtime Settings no Supabase (quem estava com o app aberto antes do deploy ainda usa canal público até recarregar).

## Estacionado (decisão ou ação do Paul)
- A5 senha de usuário de teste no histórico do git: trocar a senha ou apagar o usuário.
- A1 perfil exposto: convite com aceite é mudança de produto, e o botão de WhatsApp do mapa lê o telefone dos colegas.
- A8 "convite enviado": enviar e-mail ou oferecer link é decisão de produto.
- A7 benefícios sem implementação (Suporte VIP etc.): decisão de produto.
- M1 SameSite=None: veio em 18/03 no commit "new adjustments", sem motivo registrado; pode ser o preview em iframe. Confirmar antes de trocar para Lax.
- M2 Live cobra 1 minuto: mexe em cobrança do Live em produção.
- M5 bônus de indicação: precisa de regra nova no banco.
- M6 textos de 7 a 11 px e contraste: mexe no visual do app inteiro.
- M9 PWA: arquivos pessoais em public/, são seus.
- M10 npm audit: agora dá para rodar, porque o node_modules foi instalado (930 MB). Atualizar dependências é decisão à parte.
- M11 CI do app: roda na sua conta do GitHub.
- M12 carregamento inicial: sem medição, não otimizo às cegas.
- M13 promessa de remoção em 30 dias: não há rotina; mudar o texto ou criar a rotina.
- Worker MCP com token na URL: mudar quebra conectores existentes.
- Código sem uso e dependências duplicadas: remoção, só com teste.
- Logs de uso falsos (baixo): as rotas gravam o log com a sessão do usuário, tirar o INSERT quebraria elas.

## Estado local
- scripts/list-gemini-models.ts modificado, sem commit (seu).
- Pasta não rastreada de outra sessão do Paul, fora desta auditoria (não mexi).
- node_modules instalado em c:/dev/gaga-list (apagar libera 930 MB; typecheck e build passam a depender de reinstalar).
- Disco C: com cerca de 3,8 GB livres.
