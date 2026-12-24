# Registro PM

Aplicativo pessoal de registro de serviço, em formato PWA, para registrar atividades como atividade delegada, DEJEM e serviço: data, horário, município, local, bairros patrulhados, ponto de estacionamento (PE), pessoas abordadas, veículos abordados, ocorrências (número ocorrência, codificada, endereço, contatos e encerramento) e observações.

Este é um registro pessoal. Não é aplicativo oficial da Polícia Militar e não usa brasão oficial.

## Versão

v1.34 — rodapé no final da página inicial (Início): “Desenvolvido e mantido por Wandré Verdelho dos Santos · Dados criptografados · Privacidade · Excluir conta”, com Privacidade (`privacidade.html`) e Excluir conta clicáveis. Excluir conta pede a senha de novo + digitar EXCLUIR + confirmação final, apaga os registros do usuário em `registro_pm_atividades` e os dados locais do aparelho; o login no Supabase só é apagado se a função de `excluir-conta-supabase.sql` estiver instalada (atenção: projeto compartilhado com o DS Fashion), senão o aplicativo avisa o passo final sem prometer. v1.11 — campos da ocorrência na ordem correta do Wandre: número ocorrência, codificada, endereço, contatos e encerramento, na tela, na lista e no resumo copiável. v1.10 — dentro de Nova atividade, botão Nova ocorrência abre tela própria; pode ter várias ocorrências por atividade, editar/excluir com confirmação, entra no resumo copiável e sincroniza junto da atividade. v1.9 — botão visível Sincronizar na nuvem na tela inicial (força envio da fila e download da conta). v1.8 — retorno da confirmação de e-mail corrigido para a URL do Registro PM; Supabase ligado (projeto compartilhado com o DS Fashion, tabela separada `registro_pm_atividades` com RLS por usuário); login e sincronização ativos. Ícone PM, botão Sair e quadros ajustados no celular.

## Como funciona

- Com o Supabase configurado, a pessoa entra ou cria conta com e-mail e senha.
- Sem entrar na conta, os registros da nuvem não aparecem.
- Ao entrar, o aplicativo baixa os registros daquela conta, envia alterações e exclusões, e mantém uma fila neste aparelho se estiver offline.
- Registros antigos do modo local só sobem quando a pessoa toca em **Enviar registros deste aparelho para minha conta**.
- A tabela `registro_pm_atividades` usa Row Level Security: cada usuário só pode ver, criar, alterar e excluir registros com o próprio `user_id`.
- Backup em JSON continua disponível.
- Excluir conta (rodapé da página inicial ou aba Backup) apaga os registros da conta e os dados locais com confirmação forte; sair da conta não apaga registros da nuvem. O login no Supabase depende da função opcional em `excluir-conta-supabase.sql`.

## Supabase ligado

O Registro PM usa o mesmo projeto Supabase do DS Fashion (limite de projetos gratuitos), com tabela própria `registro_pm_atividades`, RLS ativado e policies somente para o dono do registro (`auth.uid() = user_id`). Os dados dos dois aplicativos não se misturam. `supabase-config.js` já está preenchido com a Project URL e a chave publishable pública. Nunca colocar senha do Supabase nem chave secret/`service_role` neste aplicativo.

Para usar: crie a conta no aplicativo, confirme pelo e-mail se o Supabase pedir, entre e teste salvar uma atividade. Se já houver registros locais, use o botão de enviar registros deste aparelho para a conta.

## Publicação

Publicar os arquivos no repositório `Registro-PM` do GitHub e ativar/conferir o GitHub Pages. No celular, abrir o link e adicionar à tela inicial pelo menu do navegador.
