# Registro PM

Aplicativo pessoal de registro de serviço, em formato PWA, para registrar atividades como atividade delegada, DGEM e serviço: data, horário, município, local, bairros patrulhados, ponto de estacionamento (PE), pessoas abordadas, veículos abordados e observações/ocorrências.

Este é um registro pessoal. Não é aplicativo oficial da Polícia Militar e não usa brasão oficial.

## Versão

v1.2 — quadros ajustados no celular (hora início/fim sem sobreposição, cabeçalho e campos contidos nas margens); preparada para login e sincronização com Supabase.

## Como funciona

- Com o Supabase configurado, a pessoa entra ou cria conta com e-mail e senha.
- Sem entrar na conta, os registros da nuvem não aparecem.
- Ao entrar, o aplicativo baixa os registros daquela conta, envia alterações e exclusões, e mantém uma fila neste aparelho se estiver offline.
- Registros antigos do modo local só sobem quando a pessoa toca em **Enviar registros deste aparelho para minha conta**.
- A tabela `registro_pm_atividades` usa Row Level Security: cada usuário só pode ver, criar, alterar e excluir registros com o próprio `user_id`.
- Backup em JSON continua disponível.
- Exclusão completa da conta ainda é pendência: sair da conta não apaga registros da nuvem.

Enquanto `supabase-config.js` estiver com os placeholders, o aplicativo mostra **configuração do Supabase pendente** e permite somente o modo local temporário, claramente sem sincronização.

## Ligar o Supabase

1. Crie um projeto Supabase **novo e separado**, só para o Registro PM. Não reutilize o projeto do Meu Controle Financeiro.
2. No projeto novo, abra **SQL Editor**, cole todo o conteúdo de `supabase.sql` e execute.
3. Abra **Settings → API** e copie somente estes dois valores públicos:
   - **Project URL**
   - **anon public key**
4. Envie somente esses dois valores para preencher `supabase-config.js` e publicar.
5. Nunca envie senha do Supabase nem a chave `service_role`. A chave `service_role` nunca deve entrar neste aplicativo.

Depois de preencher a configuração e publicar, crie a conta no aplicativo, confirme pelo e-mail se o Supabase pedir, entre e teste salvar uma atividade. Se já houver registros locais, use o botão de enviar registros deste aparelho para a conta.

## Publicação

Publicar os arquivos no repositório `Registro-PM` do GitHub e ativar/conferir o GitHub Pages. No celular, abrir o link e adicionar à tela inicial pelo menu do navegador.
