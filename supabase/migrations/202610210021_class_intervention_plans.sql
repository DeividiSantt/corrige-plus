begin;

create table public.class_intervention_plans (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  class_id uuid not null,
  created_by uuid not null references auth.users(id),
  title text not null check (char_length(btrim(title)) between 2 and 160),
  plan jsonb not null check (jsonb_typeof(plan) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (class_id, organization_id)
    references public.classes(id, organization_id) on delete cascade
);

create index class_intervention_plans_class_created_idx
  on public.class_intervention_plans (organization_id, class_id, created_at desc);

alter table public.class_intervention_plans enable row level security;

create policy class_intervention_plans_select_authorized
on public.class_intervention_plans for select to authenticated
using (
  exists (
    select 1 from public.classes class
    where class.id = class_intervention_plans.class_id
      and class.organization_id = class_intervention_plans.organization_id
      and (
        class.created_by = (select auth.uid())
        or (select private.has_organization_role(class.organization_id, array['organization_admin']::public.user_role[]))
      )
  )
);

create policy class_intervention_plans_insert_authorized
on public.class_intervention_plans for insert to authenticated
with check (
  created_by = (select auth.uid())
  and exists (
    select 1 from public.classes class
    where class.id = class_intervention_plans.class_id
      and class.organization_id = class_intervention_plans.organization_id
      and (
        class.created_by = (select auth.uid())
        or (select private.has_organization_role(class.organization_id, array['organization_admin']::public.user_role[]))
      )
  )
);

create policy class_intervention_plans_update_authorized
on public.class_intervention_plans for update to authenticated
using (
  exists (
    select 1 from public.classes class
    where class.id = class_intervention_plans.class_id
      and class.organization_id = class_intervention_plans.organization_id
      and (
        class.created_by = (select auth.uid())
        or (select private.has_organization_role(class.organization_id, array['organization_admin']::public.user_role[]))
      )
  )
)
with check (
  exists (
    select 1 from public.classes class
    where class.id = class_intervention_plans.class_id
      and class.organization_id = class_intervention_plans.organization_id
      and (
        class.created_by = (select auth.uid())
        or (select private.has_organization_role(class.organization_id, array['organization_admin']::public.user_role[]))
      )
  )
);

create policy class_intervention_plans_delete_authorized
on public.class_intervention_plans for delete to authenticated
using (
  (select private.has_organization_role(organization_id, array['organization_admin']::public.user_role[]))
);

create or replace function private.protect_class_intervention_plan_identity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.organization_id is distinct from old.organization_id
    or new.class_id is distinct from old.class_id
    or new.created_by is distinct from old.created_by then
    raise exception 'CLASS_INTERVENTION_PLAN_IDENTITY_IMMUTABLE';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger class_intervention_plans_protect_identity
before update on public.class_intervention_plans
for each row execute function private.protect_class_intervention_plan_identity();

create table public.class_intervention_generation_requests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  requested_by uuid not null references auth.users(id) on delete cascade,
  idempotency_key uuid not null,
  created_at timestamptz not null default now(),
  unique (organization_id, requested_by, idempotency_key)
);

create index class_intervention_requests_org_created_idx
  on public.class_intervention_generation_requests (organization_id, created_at desc);
create index class_intervention_requests_user_created_idx
  on public.class_intervention_generation_requests (organization_id, requested_by, created_at desc);

alter table public.class_intervention_generation_requests enable row level security;
revoke all on public.class_intervention_generation_requests from public, anon, authenticated;
grant select, insert, update, delete on public.class_intervention_generation_requests to service_role;

create or replace function public.reserve_class_intervention_generation(
  p_organization_id uuid,
  p_user_id uuid,
  p_idempotency_key uuid,
  p_user_daily_limit integer,
  p_organization_monthly_limit integer
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing boolean;
  v_user_count integer;
  v_organization_count integer;
begin
  if p_organization_id is null or p_user_id is null or p_idempotency_key is null
    or p_user_daily_limit < 1 or p_organization_monthly_limit < 1 then
    raise exception 'INVALID_CLASS_INTERVENTION_RESERVATION';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_organization_id::text, 0));

  delete from public.class_intervention_generation_requests request
  where request.organization_id = p_organization_id
    and request.created_at < date_trunc('month', now());

  select exists (
    select 1 from public.class_intervention_generation_requests request
    where request.organization_id = p_organization_id
      and request.requested_by = p_user_id
      and request.idempotency_key = p_idempotency_key
  ) into v_existing;
  if v_existing then return 'duplicate'; end if;

  select count(*)::integer into v_user_count
  from public.class_intervention_generation_requests request
  where request.organization_id = p_organization_id
    and request.requested_by = p_user_id
    and request.created_at >= date_trunc('day', now());
  if v_user_count >= p_user_daily_limit then return 'user_limit'; end if;

  select count(*)::integer into v_organization_count
  from public.class_intervention_generation_requests request
  where request.organization_id = p_organization_id
    and request.created_at >= date_trunc('month', now());
  if v_organization_count >= p_organization_monthly_limit then return 'organization_limit'; end if;

  insert into public.class_intervention_generation_requests (
    organization_id, requested_by, idempotency_key
  ) values (p_organization_id, p_user_id, p_idempotency_key);

  return 'reserved';
end;
$$;

revoke all on function private.protect_class_intervention_plan_identity() from public, anon, authenticated;
revoke all on function public.reserve_class_intervention_generation(uuid, uuid, uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.reserve_class_intervention_generation(uuid, uuid, uuid, integer, integer) to service_role;
grant select, insert, update, delete on public.class_intervention_plans to authenticated;

commit;
