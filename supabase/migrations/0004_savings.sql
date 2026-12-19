-- F-020/F-021: proyectos de ahorro y aportes manuales.
-- Toda tabla nueva se crea con RLS activado desde la primera migración.

create table if not exists public.savings_projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  target_cents integer not null check (target_cents > 0),
  initial_amount_cents integer not null default 0 check (initial_amount_cents >= 0),
  monthly_contribution_cents integer not null default 0 check (monthly_contribution_cents >= 0),
  currency char(3) not null default 'EUR',
  target_date date,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.savings_contributions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  project_id uuid not null references public.savings_projects (id) on delete cascade,
  amount_cents integer not null check (amount_cents > 0),
  contribution_date date not null,
  period text not null check (period ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  note text check (note is null or char_length(note) <= 120),
  created_at timestamptz not null default now()
);

create index if not exists savings_projects_user_id_idx
  on public.savings_projects (user_id, archived_at, created_at desc);
create index if not exists savings_contributions_project_idx
  on public.savings_contributions (project_id, contribution_date desc);
create index if not exists savings_contributions_user_period_idx
  on public.savings_contributions (user_id, period);

-- Un aporte nunca puede engancharse a un proyecto de otro usuario.
create or replace function public.savings_contributions_check_project_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.savings_projects as project
    where project.id = new.project_id
      and project.user_id = new.user_id
  ) then
    raise exception 'El proyecto de ahorro no es válido.';
  end if;

  return new;
end;
$$;

drop trigger if exists savings_contributions_check_owner on public.savings_contributions;

create trigger savings_contributions_check_owner
  before insert or update of project_id, user_id on public.savings_contributions
  for each row execute function public.savings_contributions_check_project_owner();

drop trigger if exists savings_projects_set_updated_at on public.savings_projects;

create trigger savings_projects_set_updated_at
  before update on public.savings_projects
  for each row execute function public.set_updated_at();

alter table public.savings_projects enable row level security;
alter table public.savings_contributions enable row level security;

drop policy if exists "savings_projects_select_own" on public.savings_projects;
drop policy if exists "savings_projects_insert_own" on public.savings_projects;
drop policy if exists "savings_projects_update_own" on public.savings_projects;
drop policy if exists "savings_projects_delete_own" on public.savings_projects;
drop policy if exists "savings_contributions_select_own" on public.savings_contributions;
drop policy if exists "savings_contributions_insert_own" on public.savings_contributions;
drop policy if exists "savings_contributions_update_own" on public.savings_contributions;
drop policy if exists "savings_contributions_delete_own" on public.savings_contributions;

create policy "savings_projects_select_own"
  on public.savings_projects for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "savings_projects_insert_own"
  on public.savings_projects for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "savings_projects_update_own"
  on public.savings_projects for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "savings_projects_delete_own"
  on public.savings_projects for delete to authenticated
  using ((select auth.uid()) = user_id);

create policy "savings_contributions_select_own"
  on public.savings_contributions for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "savings_contributions_insert_own"
  on public.savings_contributions for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "savings_contributions_update_own"
  on public.savings_contributions for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "savings_contributions_delete_own"
  on public.savings_contributions for delete to authenticated
  using ((select auth.uid()) = user_id);
