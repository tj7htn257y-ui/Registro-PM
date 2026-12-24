-- Registro PM: função para o próprio usuário apagar o login (auth.users),
-- chamada pelo aplicativo em "Excluir conta" (v1.34) depois de apagar os
-- registros de registro_pm_atividades.
--
-- ATENÇÃO antes de rodar: o Registro PM usa o MESMO projeto Supabase do
-- DS Fashion. Apagar o login apaga o acesso inteiro desse e-mail no
-- projeto, inclusive em outro aplicativo que use o mesmo login, e tabelas
-- com chave estrangeira para auth.users com ON DELETE CASCADE podem
-- apagar dados ligados a esse usuário. Só rode se isso for o desejado.
-- Sem esta função instalada, o aplicativo apaga os registros e avisa que
-- o login continua existindo, para o desenvolvedor apagar manualmente.
--
-- Cole no SQL Editor do projeto e toque em Run. Não apaga dados de
-- ninguém ao instalar; só cria a função.

create or replace function public.registro_pm_excluir_minha_conta()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;
  delete from public.registro_pm_atividades where user_id = uid;
  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.registro_pm_excluir_minha_conta() from public;
revoke all on function public.registro_pm_excluir_minha_conta() from anon;
grant execute on function public.registro_pm_excluir_minha_conta() to authenticated;
