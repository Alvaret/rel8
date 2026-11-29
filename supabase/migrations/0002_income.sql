-- F-018: ingresos puntuales y periódicos con sus ocurrencias ("hijos").
-- Toda tabla nueva se crea con RLS activado desde la primera migración.

do $$
begin
  if not exists (select 1 from pg_type where typname = 'income_type') then
    create type public.income_type as enum ('one_time', 'recurring');
  end if;

  if not exists (select 1 from pg_type where typname = 'income_recurrence') then
    create type public.income_recurrence as enum ('monthly', 'selected_months');
  end if;
end $$;

-- Plantilla del ingreso. Un ingreso puntual también tiene start_period/end_period
-- (coinciden con el mes de su fecha prevista) para que todos compartan el modelo.
create table if not exists public.income_sources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  amount_cents integer not null check (amount_cents > 0),
  currency char(3) not null default 'EUR',
  type public.income_type not null,
  recurrence public.income_recurrence,
  start_period text not null check (start_period ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  end_period text not null check (end_period ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  selected_months smallint[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint income_sources_period_order check (end_period >= start_period),
  constraint income_sources_recurrence_valid check (
    (type = 'recurring' and recurrence is not null) or
    (type = 'one_time' and recurrence is null)
  ),
  constraint income_sources_selected_months_valid check (
    recurrence is distinct from 'selected_months'
    or cardinality(selected_months) > 0
  ),
  constraint income_sources_selected_months_range check (
    selected_months <@ array[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[]
  )
);

-- Hijos/ocurrencias: importe efectivo, fecha prevista y estado recibido.
create table if not exists public.income_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  source_id uuid not null references public.income_sources (id) on delete cascade,
  amount_cents integer not null check (amount_cents > 0),
  uses_template_amount boolean not null default true,
  expected_date date not null,
  period text not null check (period ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  received_at timestamptz,
  created_at timestamptz not null default now(),
  constraint income_entries_source_period_unique unique (source_id, period)
);

create index if not exists income_sources_user_id_idx on public.income_sources (user_id, type);
create index if not exists income_entries_user_period_idx on public.income_entries (user_id, period);
create index if not exists income_entries_source_idx on public.income_entries (source_id, expected_date);

-- Un hijo nunca puede engancharse a la plantilla de otro usuario.
create or replace function public.income_entries_check_source_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.income_sources as source
    where source.id = new.source_id
      and source.user_id = new.user_id
  ) then
    raise exception 'El ingreso al que pertenece esta ocurrencia no es tuyo.';
  end if;

  return new;
end;
$$;

drop trigger if exists income_entries_check_owner on public.income_entries;

create trigger income_entries_check_owner
  before insert or update of source_id, user_id on public.income_entries
  for each row execute function public.income_entries_check_source_owner();

drop trigger if exists income_sources_set_updated_at on public.income_sources;

create trigger income_sources_set_updated_at
  before update on public.income_sources
  for each row execute function public.set_updated_at();

alter table public.income_sources enable row level security;
alter table public.income_entries enable row level security;

drop policy if exists "income_sources_select_own" on public.income_sources;
drop policy if exists "income_sources_insert_own" on public.income_sources;
drop policy if exists "income_sources_update_own" on public.income_sources;
drop policy if exists "income_sources_delete_own" on public.income_sources;
drop policy if exists "income_entries_select_own" on public.income_entries;
drop policy if exists "income_entries_insert_own" on public.income_entries;
drop policy if exists "income_entries_update_own" on public.income_entries;
drop policy if exists "income_entries_delete_own" on public.income_entries;

create policy "income_sources_select_own"
  on public.income_sources for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "income_sources_insert_own"
  on public.income_sources for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "income_sources_update_own"
  on public.income_sources for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "income_sources_delete_own"
  on public.income_sources for delete
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "income_entries_select_own"
  on public.income_entries for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "income_entries_insert_own"
  on public.income_entries for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "income_entries_update_own"
  on public.income_entries for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "income_entries_delete_own"
  on public.income_entries for delete
  to authenticated
  using ((select auth.uid()) = user_id);
