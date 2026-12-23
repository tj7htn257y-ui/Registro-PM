-- Registro PM: correção do erro 403 "permission denied for table
-- registro_pm_atividades" mesmo logado.
-- Cole no SQL Editor do projeto ds-fashion e toque em Run.
-- Não apaga dados, não libera leitura para anon e mantém o RLS
-- somente com auth.uid() = user_id.

grant usage on schema public to authenticated;
revoke all on table public.registro_pm_atividades from anon;
grant select, insert, update, delete
  on table public.registro_pm_atividades
  to authenticated;

alter table public.registro_pm_atividades enable row level security;

drop policy if exists "registro_pm_select_own" on public.registro_pm_atividades;
create policy "registro_pm_select_own"
on public.registro_pm_atividades
for select
to authenticated
using (auth.uid() = user_id);

drop policy if exists "registro_pm_insert_own" on public.registro_pm_atividades;
create policy "registro_pm_insert_own"
on public.registro_pm_atividades
for insert
to authenticated
with check (auth.uid() = user_id);

drop policy if exists "registro_pm_update_own" on public.registro_pm_atividades;
create policy "registro_pm_update_own"
on public.registro_pm_atividades
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "registro_pm_delete_own" on public.registro_pm_atividades;
create policy "registro_pm_delete_own"
on public.registro_pm_atividades
for delete
to authenticated
using (auth.uid() = user_id);
