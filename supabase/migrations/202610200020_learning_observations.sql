begin;

create table public.learning_observations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  recorded_by uuid not null references auth.users(id),
  occurred_on date not null default current_date,
  activity_title text check (activity_title is null or char_length(btrim(activity_title)) <= 160),
  skill_name text check (skill_name is null or char_length(btrim(skill_name)) <= 180),
  completed text check (completed is null or char_length(btrim(completed)) <= 1000),
  not_completed text check (not_completed is null or char_length(btrim(not_completed)) <= 1000),
  demonstrated text check (demonstrated is null or char_length(btrim(demonstrated)) <= 1000),
  support_needed text check (support_needed is null or char_length(btrim(support_needed)) <= 1000),
  created_at timestamptz not null default now(),
  check (
    nullif(btrim(coalesce(completed, '')), '') is not null
    or nullif(btrim(coalesce(not_completed, '')), '') is not null
    or nullif(btrim(coalesce(demonstrated, '')), '') is not null
    or nullif(btrim(coalesce(support_needed, '')), '') is not null
  )
);

create index learning_observations_student_date_idx
  on public.learning_observations (organization_id, student_id, occurred_on desc, created_at desc);
create index learning_observations_class_date_idx
  on public.learning_observations (organization_id, class_id, occurred_on desc);

alter table public.learning_observations enable row level security;

create policy learning_observations_select_authorized
on public.learning_observations for select to authenticated
using (
  exists (
    select 1
    from public.classes class
    join public.students student on student.id = learning_observations.student_id
    where class.id = learning_observations.class_id
      and class.organization_id = learning_observations.organization_id
      and student.class_id = class.id
      and student.organization_id = class.organization_id
      and (
        class.created_by = (select auth.uid())
        or (select private.has_organization_role(class.organization_id, array['organization_admin']::public.user_role[]))
      )
  )
);

create policy learning_observations_insert_authorized
on public.learning_observations for insert to authenticated
with check (
  recorded_by = (select auth.uid())
  and exists (
    select 1
    from public.classes class
    join public.students student on student.id = learning_observations.student_id
    where class.id = learning_observations.class_id
      and class.organization_id = learning_observations.organization_id
      and student.class_id = class.id
      and student.organization_id = class.organization_id
      and student.deleted_at is null
      and (
        class.created_by = (select auth.uid())
        or (select private.has_organization_role(class.organization_id, array['organization_admin']::public.user_role[]))
      )
  )
);

create policy learning_observations_delete_authorized
on public.learning_observations for delete to authenticated
using (
  exists (
    select 1 from public.classes class
    where class.id = learning_observations.class_id
      and class.organization_id = learning_observations.organization_id
      and (
        class.created_by = (select auth.uid())
        or (select private.has_organization_role(class.organization_id, array['organization_admin']::public.user_role[]))
      )
  )
);

grant select, insert, delete on public.learning_observations to authenticated;

commit;
