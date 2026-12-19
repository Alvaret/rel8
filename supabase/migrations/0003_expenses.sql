-- F-019: gastos puntuales y periódicos con subcategorías y ocurrencias ("hijos").
-- Toda tabla nueva se crea con RLS activado desde la primera migración.

do $$
begin
  if not exists (select 1 from pg_type where typname = 'expense_category') then
    create type public.expense_category as enum ('planned', 'financing');
  end if;

  if not exists (select 1 from pg_type where typname = 'expense_type') then
    create type public.expense_type as enum ('one_time', 'recurring');
  end if;

  if not exists (select 1 from pg_type where typname = 'expense_recurrence') then
    create type public.expense_recurrence as enum ('monthly', 'selected_months');
  end if;
end $$;

-- Subcategorías globales por usuario (reutilizables entre categorías padre).
create table if not exists public.expense_subcategories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 60),
  name_normalized text not null check (char_length(name_normalized) between 1 and 60),
  created_at timestamptz not null default now(),
  constraint expense_subcategories_user_name_unique unique (user_id, name_normalized)
);

-- Plantilla del gasto.
create table if not exists public.expense_sources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  category public.expense_category not null,
  subcategory_id uuid not null references public.expense_subcategories (id) on delete restrict,
  amount_cents integer not null check (amount_cents > 0),
  currency char(3) not null default 'EUR',
  type public.expense_type not null,
  recurrence public.expense_recurrence,
  start_period text not null check (start_period ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  end_period text not null check (end_period ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  selected_months smallint[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint expense_sources_period_order check (end_period >= start_period),
  constraint expense_sources_recurrence_valid check (
    (type = 'recurring' and recurrence is not null) or
    (type = 'one_time' and recurrence is null)
  ),
  constraint expense_sources_selected_months_valid check (
    recurrence is distinct from 'selected_months'
    or cardinality(selected_months) > 0
  ),
  constraint expense_sources_selected_months_range check (
    selected_months <@ array[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[]
  )
);

-- Ocurrencias: importe efectivo, fecha prevista y estado pagado.
create table if not exists public.expense_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  source_id uuid not null references public.expense_sources (id) on delete cascade,
  amount_cents integer not null check (amount_cents > 0),
  uses_template_amount boolean not null default true,
  expected_date date not null,
  period text not null check (period ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  constraint expense_entries_source_period_unique unique (source_id, period)
);

create index if not exists expense_subcategories_user_id_idx
  on public.expense_subcategories (user_id, name_normalized);
create index if not exists expense_sources_user_id_idx
  on public.expense_sources (user_id, category, type);
create index if not exists expense_sources_subcategory_idx
  on public.expense_sources (subcategory_id);
create index if not exists expense_entries_user_period_idx
  on public.expense_entries (user_id, period);
create index if not exists expense_entries_source_idx
  on public.expense_entries (source_id, expected_date);

-- La subcategoría elegida debe pertenecer al mismo usuario.
create or replace function public.expense_sources_check_subcategory_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.expense_subcategories as subcategory
    where subcategory.id = new.subcategory_id
      and subcategory.user_id = new.user_id
  ) then
    raise exception 'La subcategoría elegida no es válida.';
  end if;

  return new;
end;
$$;

drop trigger if exists expense_sources_check_subcategory_owner on public.expense_sources;

create trigger expense_sources_check_subcategory_owner
  before insert or update of subcategory_id, user_id on public.expense_sources
  for each row execute function public.expense_sources_check_subcategory_owner();

-- Un hijo nunca puede engancharse a la plantilla de otro usuario.
create or replace function public.expense_entries_check_source_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.expense_sources as source
    where source.id = new.source_id
      and source.user_id = new.user_id
  ) then
    raise exception 'El gasto al que pertenece esta ocurrencia no es tuyo.';
  end if;

  return new;
end;
$$;

drop trigger if exists expense_entries_check_owner on public.expense_entries;

create trigger expense_entries_check_owner
  before insert or update of source_id, user_id on public.expense_entries
  for each row execute function public.expense_entries_check_source_owner();

drop trigger if exists expense_sources_set_updated_at on public.expense_sources;

create trigger expense_sources_set_updated_at
  before update on public.expense_sources
  for each row execute function public.set_updated_at();

alter table public.expense_subcategories enable row level security;
alter table public.expense_sources enable row level security;
alter table public.expense_entries enable row level security;

drop policy if exists "expense_subcategories_select_own" on public.expense_subcategories;
drop policy if exists "expense_subcategories_insert_own" on public.expense_subcategories;
drop policy if exists "expense_subcategories_update_own" on public.expense_subcategories;
drop policy if exists "expense_subcategories_delete_own" on public.expense_subcategories;
drop policy if exists "expense_sources_select_own" on public.expense_sources;
drop policy if exists "expense_sources_insert_own" on public.expense_sources;
drop policy if exists "expense_sources_update_own" on public.expense_sources;
drop policy if exists "expense_sources_delete_own" on public.expense_sources;
drop policy if exists "expense_entries_select_own" on public.expense_entries;
drop policy if exists "expense_entries_insert_own" on public.expense_entries;
drop policy if exists "expense_entries_update_own" on public.expense_entries;
drop policy if exists "expense_entries_delete_own" on public.expense_entries;

create policy "expense_subcategories_select_own"
  on public.expense_subcategories for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "expense_subcategories_insert_own"
  on public.expense_subcategories for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "expense_subcategories_update_own"
  on public.expense_subcategories for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "expense_subcategories_delete_own"
  on public.expense_subcategories for delete
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "expense_sources_select_own"
  on public.expense_sources for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "expense_sources_insert_own"
  on public.expense_sources for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "expense_sources_update_own"
  on public.expense_sources for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "expense_sources_delete_own"
  on public.expense_sources for delete
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "expense_entries_select_own"
  on public.expense_entries for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "expense_entries_insert_own"
  on public.expense_entries for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "expense_entries_update_own"
  on public.expense_entries for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "expense_entries_delete_own"
  on public.expense_entries for delete
  to authenticated
  using ((select auth.uid()) = user_id);
