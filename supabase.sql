-- Registro PM v1.1
-- Cole este arquivo inteiro no SQL Editor de um projeto Supabase NOVO e separado,
-- criado só para o Registro PM. Não rode no projeto do Meu Controle Financeiro.

create extension if not exists pgcrypto;

create table if not exists public.registro_pm_atividades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  dados jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists registro_pm_atividades_user_updated_idx
  on public.registro_pm_atividades (user_id, updated_at desc);

create or replace function public.registro_pm_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists registro_pm_atividades_set_updated_at
  on public.registro_pm_atividades;

create trigger registro_pm_atividades_set_updated_at
before update on public.registro_pm_atividades
for each row execute function public.registro_pm_set_updated_at();

alter table public.registro_pm_atividades enable row level security;

revoke all on public.registro_pm_atividades from anon;
grant select, insert, update, delete on public.registro_pm_atividades to authenticated;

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
