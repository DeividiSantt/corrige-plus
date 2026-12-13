begin;

create table public.organization_subjects (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 120),
  normalized_name text not null,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  unique (organization_id, normalized_name),
  check (normalized_name = lower(btrim(name)))
);

alter table public.organization_subjects enable row level security;

create policy organization_subjects_select_members
on public.organization_subjects for select to authenticated
using ((select private.has_organization_access(organization_id)));

create policy organization_subjects_insert_members
on public.organization_subjects for insert to authenticated
with check (
  (select private.has_organization_access(organization_id))
  and created_by = (select auth.uid())
);

grant select, insert on public.organization_subjects to authenticated;

commit;
