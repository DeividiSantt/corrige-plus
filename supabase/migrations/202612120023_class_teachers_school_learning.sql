begin;

-- ---------------------------------------------------------------------------
-- 1. Membros ativos/inativos: desativar remove o acesso sem apagar histórico.
-- ---------------------------------------------------------------------------
alter table public.organization_memberships
  add column if not exists status text not null default 'active'
  check (status in ('active', 'inactive'));

create or replace function private.has_organization_access(target_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_platform_admin() or exists (
    select 1
    from public.organization_memberships
    where user_id = (select auth.uid())
      and organization_id = target_organization_id
      and status = 'active'
  );
$$;

create or replace function private.has_organization_role(
  target_organization_id uuid,
  allowed_roles public.user_role[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_platform_admin() or exists (
    select 1
    from public.organization_memberships
    where user_id = (select auth.uid())
      and organization_id = target_organization_id
      and status = 'active'
      and role = any(allowed_roles)
  );
$$;

-- ---------------------------------------------------------------------------
-- 2. Vínculo professor–turma.
-- ---------------------------------------------------------------------------
create table public.class_teachers (
  class_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  subject text check (subject is null or char_length(btrim(subject)) between 1 and 120),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (class_id, user_id),
  foreign key (class_id, organization_id)
    references public.classes(id, organization_id) on delete cascade
);

create index class_teachers_user_idx on public.class_teachers (user_id, organization_id);
alter table public.class_teachers enable row level security;

-- Backfill: o criador de cada turma passa a constar como professor vinculado.
insert into public.class_teachers (class_id, user_id, organization_id, subject, created_by)
select classes.id, classes.created_by, classes.organization_id, classes.subject, classes.created_by
from public.classes
on conflict do nothing;

-- Funções auxiliares em security definer evitam recursão entre políticas e
-- não dependem de o usuário poder ler organization_memberships.
create or replace function private.is_active_member(target_organization_id uuid, target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.organization_memberships
    where organization_id = target_organization_id
      and user_id = target_user_id
      and status = 'active'
  );
$$;

revoke all on function private.is_active_member(uuid, uuid) from public, anon;
grant execute on function private.is_active_member(uuid, uuid) to authenticated;

create or replace function private.is_class_teacher(target_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.class_teachers link
    join public.organization_memberships membership
      on membership.organization_id = link.organization_id
      and membership.user_id = link.user_id
      and membership.status = 'active'
    where link.class_id = target_class_id
      and link.user_id = (select auth.uid())
  );
$$;

create or replace function private.can_view_class(target_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.classes cls
    where cls.id = target_class_id
      and (select private.has_organization_access(cls.organization_id))
      and (
        cls.created_by = (select auth.uid())
        or (select private.has_organization_role(cls.organization_id, array['organization_admin']::public.user_role[]))
        or (select private.is_class_teacher(cls.id))
      )
  );
$$;

create or replace function private.is_exam_linked_teacher(target_exam_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.exams exam
    where exam.id = target_exam_id and (select private.is_class_teacher(exam.class_id))
  ) or exists (
    select 1 from public.exam_classes link
    where link.exam_id = target_exam_id and (select private.is_class_teacher(link.class_id))
  );
$$;

create or replace function private.is_sheet_linked_teacher(target_answer_sheet_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.answer_sheets sheet
    where sheet.id = target_answer_sheet_id
      and sheet.deleted_at is null
      and (select private.is_class_teacher(sheet.class_id))
  );
$$;

revoke all on function private.is_class_teacher(uuid) from public, anon;
revoke all on function private.can_view_class(uuid) from public, anon;
revoke all on function private.is_exam_linked_teacher(uuid) from public, anon;
revoke all on function private.is_sheet_linked_teacher(uuid) from public, anon;
grant execute on function private.is_class_teacher(uuid) to authenticated;
grant execute on function private.can_view_class(uuid) to authenticated;
grant execute on function private.is_exam_linked_teacher(uuid) to authenticated;
grant execute on function private.is_sheet_linked_teacher(uuid) to authenticated;

create policy class_teachers_select_authorized
on public.class_teachers for select to authenticated
using (
  user_id = (select auth.uid())
  or (select private.can_view_class(class_id))
);

create policy class_teachers_insert_admins
on public.class_teachers for insert to authenticated
with check (
  (select private.has_organization_role(organization_id, array['organization_admin']::public.user_role[]))
  and created_by = (select auth.uid())
  and (select private.is_active_member(organization_id, user_id))
);

create policy class_teachers_delete_admins
on public.class_teachers for delete to authenticated
using ((select private.has_organization_role(organization_id, array['organization_admin']::public.user_role[])));

grant select, insert, delete on public.class_teachers to authenticated;
-- Concessões explícitas: projetos novos do Supabase não dão acesso automático
-- às tabelas criadas por migrations.
grant select, insert, update, delete on public.class_teachers to service_role;
grant select on public.organization_memberships to authenticated;
grant select, insert, update, delete on public.organization_memberships to service_role;
grant select, insert, update, delete on public.school_invitations to service_role;

create or replace function private.audit_class_teacher_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.class_teachers;
begin
  v_row := coalesce(new, old);
  -- Exclusões em cascata feitas pelo sistema (sem usuário) não geram registro.
  if (select auth.uid()) is null
    or not exists (select 1 from public.organizations where id = v_row.organization_id) then
    return null;
  end if;
  insert into public.audit_logs (organization_id, user_id, action, entity_type, entity_id, metadata)
  values (
    v_row.organization_id,
    (select auth.uid()),
    case when tg_op = 'INSERT' then 'class_teacher_linked' else 'class_teacher_unlinked' end,
    'class',
    v_row.class_id,
    jsonb_build_object('teacher_user_id', v_row.user_id)
  );
  return null;
end;
$$;

create trigger class_teachers_audit
after insert or delete on public.class_teachers
for each row execute function private.audit_class_teacher_change();

-- Turmas novas: o criador entra automaticamente como professor vinculado.
create or replace function private.link_class_creator()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.class_teachers (class_id, user_id, organization_id, subject, created_by)
  values (new.id, new.created_by, new.organization_id, new.subject, new.created_by)
  on conflict do nothing;
  return new;
end;
$$;

create trigger classes_link_creator
after insert on public.classes
for each row execute function private.link_class_creator();

-- ---------------------------------------------------------------------------
-- 3. Leitura para professores vinculados (políticas permissivas adicionais;
--    as políticas de escrita existentes continuam valendo só para criador e
--    coordenação).
-- ---------------------------------------------------------------------------
create policy classes_select_linked_teacher
on public.classes for select to authenticated
using ((select private.is_class_teacher(id)));

create policy students_select_linked_teacher
on public.students for select to authenticated
using ((select private.is_class_teacher(class_id)));

create policy answer_sheets_select_linked_teacher
on public.answer_sheets for select to authenticated
using ((select private.is_class_teacher(class_id)));

create policy exams_select_linked_teacher
on public.exams for select to authenticated
using ((select private.is_exam_linked_teacher(id)));

create policy exam_classes_select_linked_teacher
on public.exam_classes for select to authenticated
using ((select private.is_class_teacher(class_id)));

create policy confirmed_question_results_select_linked_teacher
on public.confirmed_question_results for select to authenticated
using ((select private.is_sheet_linked_teacher(answer_sheet_id)));

-- O mapeamento questão → habilidade não identifica alunos; todos os membros
-- da instituição podem consultá-lo (necessário para copiar mapeamentos).
create policy exam_question_skills_select_members
on public.exam_question_skills for select to authenticated
using ((select private.has_organization_access(organization_id)));

-- ---------------------------------------------------------------------------
-- 4. Membro inativo perde acesso a tudo da instituição, inclusive ao que criou.
-- ---------------------------------------------------------------------------
create policy classes_require_active_membership on public.classes
as restrictive for all to authenticated
using ((select private.has_organization_access(organization_id)))
with check ((select private.has_organization_access(organization_id)));

create policy students_require_active_membership on public.students
as restrictive for all to authenticated
using ((select private.has_organization_access(organization_id)))
with check ((select private.has_organization_access(organization_id)));

create policy exams_require_active_membership on public.exams
as restrictive for all to authenticated
using ((select private.has_organization_access(organization_id)))
with check ((select private.has_organization_access(organization_id)));

create policy answer_sheets_require_active_membership on public.answer_sheets
as restrictive for all to authenticated
using ((select private.has_organization_access(organization_id)))
with check ((select private.has_organization_access(organization_id)));

create policy processing_batches_require_active_membership on public.processing_batches
as restrictive for all to authenticated
using ((select private.has_organization_access(organization_id)))
with check ((select private.has_organization_access(organization_id)));

create policy exam_classes_require_active_membership on public.exam_classes
as restrictive for all to authenticated
using ((select private.has_organization_access(organization_id)))
with check ((select private.has_organization_access(organization_id)));

create policy confirmed_question_results_require_active_membership on public.confirmed_question_results
as restrictive for all to authenticated
using ((select private.has_organization_access(organization_id)))
with check ((select private.has_organization_access(organization_id)));

-- ---------------------------------------------------------------------------
-- 5. Catálogo de habilidades: descrição completa (BNCC) e edição pela
--    coordenação.
-- ---------------------------------------------------------------------------
alter table public.learning_skills
  add column if not exists description text
  check (description is null or char_length(description) <= 2000);

create policy learning_skills_update_admins
on public.learning_skills for update to authenticated
using ((select private.has_organization_role(organization_id, array['organization_admin']::public.user_role[])))
with check ((select private.has_organization_role(organization_id, array['organization_admin']::public.user_role[])));

grant update (bncc_code, description) on public.learning_skills to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Convites podem já indicar matérias e turmas do professor.
-- ---------------------------------------------------------------------------
alter table public.school_invitations
  add column if not exists class_ids uuid[] not null default '{}',
  add column if not exists subjects text[] not null default '{}';

-- ---------------------------------------------------------------------------
-- 7. Gestão de papel e status pela coordenação.
-- ---------------------------------------------------------------------------
create or replace function public.set_organization_member_access(
  p_organization_id uuid,
  p_user_id uuid,
  p_role public.user_role,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_previous public.organization_memberships;
begin
  if (select auth.uid()) is null then
    raise exception 'authentication required';
  end if;
  if not (select private.has_organization_role(p_organization_id, array['organization_admin']::public.user_role[])) then
    raise exception 'only organization admins can manage members';
  end if;
  if p_user_id = (select auth.uid()) then
    raise exception 'you cannot change your own access';
  end if;
  if p_role not in ('teacher', 'organization_admin') then
    raise exception 'invalid role';
  end if;
  if p_status not in ('active', 'inactive') then
    raise exception 'invalid status';
  end if;
  if not exists (
    select 1 from public.organizations
    where id = p_organization_id and kind = 'school'
  ) then
    raise exception 'members can only be managed in schools';
  end if;

  select * into v_previous
  from public.organization_memberships
  where organization_id = p_organization_id and user_id = p_user_id
  for update;

  if v_previous.user_id is null then
    raise exception 'member not found';
  end if;

  update public.organization_memberships
  set role = p_role, status = p_status
  where organization_id = p_organization_id and user_id = p_user_id;

  if not exists (
    select 1 from public.organization_memberships
    where organization_id = p_organization_id
      and role = 'organization_admin'
      and status = 'active'
  ) then
    raise exception 'the school must keep at least one active coordinator';
  end if;

  insert into public.audit_logs (organization_id, user_id, action, entity_type, entity_id, metadata)
  values (
    p_organization_id,
    (select auth.uid()),
    'member_access_changed',
    'organization_membership',
    v_previous.id,
    jsonb_build_object(
      'member_user_id', p_user_id,
      'previous_role', v_previous.role,
      'role', p_role,
      'previous_status', v_previous.status,
      'status', p_status
    )
  );
end;
$$;

revoke all on function public.set_organization_member_access(uuid, uuid, public.user_role, text) from public, anon;
grant execute on function public.set_organization_member_access(uuid, uuid, public.user_role, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 8. Copiar habilidades de outra avaliação com o mesmo número de questões.
-- ---------------------------------------------------------------------------
create or replace function public.copy_exam_question_skills(
  p_source_exam_version_id uuid,
  p_target_exam_version_id uuid
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_organization_id uuid;
  v_source_organization_id uuid;
  v_copied integer;
begin
  if (select auth.uid()) is null then
    raise exception 'authentication required';
  end if;

  select exam.organization_id into v_organization_id
  from public.exam_versions version
  join public.exams exam on exam.id = version.exam_id
  where version.id = p_target_exam_version_id
    and exam.deleted_at is null
    and (select private.has_organization_access(exam.organization_id))
    and (exam.created_by = (select auth.uid())
      or (select private.has_organization_role(exam.organization_id, array['organization_admin']::public.user_role[])));
  if v_organization_id is null then
    raise exception 'target exam version not found or unauthorized';
  end if;

  select exam.organization_id into v_source_organization_id
  from public.exam_versions version
  join public.exams exam on exam.id = version.exam_id
  where version.id = p_source_exam_version_id and exam.deleted_at is null;
  if v_source_organization_id is distinct from v_organization_id then
    raise exception 'source exam version not found';
  end if;

  if (select count(*) from public.exam_questions where exam_version_id = p_source_exam_version_id)
    <> (select count(*) from public.exam_questions where exam_version_id = p_target_exam_version_id) then
    raise exception 'exams must have the same number of questions';
  end if;

  delete from public.exam_question_skills mapping
  using public.exam_questions question
  where mapping.question_id = question.id
    and question.exam_version_id = p_target_exam_version_id;

  insert into public.exam_question_skills (question_id, skill_id, organization_id, created_by)
  select target.id, mapping.skill_id, v_organization_id, (select auth.uid())
  from public.exam_question_skills mapping
  join public.exam_questions source on source.id = mapping.question_id
  join public.exam_questions target
    on target.exam_version_id = p_target_exam_version_id
    and target.question_number = source.question_number
  where source.exam_version_id = p_source_exam_version_id
    and mapping.organization_id = v_organization_id
  on conflict do nothing;

  get diagnostics v_copied = row_count;
  return v_copied;
end;
$$;

revoke all on function public.copy_exam_question_skills(uuid, uuid) from public, anon;
grant execute on function public.copy_exam_question_skills(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 9. Resultados por aluno × habilidade × avaliação (respeita a RLS do usuário).
-- ---------------------------------------------------------------------------
create or replace function public.student_skill_results(
  p_organization_id uuid,
  p_class_id uuid default null,
  p_student_id uuid default null
)
returns table (
  class_id uuid,
  student_id uuid,
  skill_id uuid,
  exam_id uuid,
  assessed_on date,
  correct numeric,
  total numeric,
  sample_size integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  with question_skills as (
    select
      mapping.question_id,
      mapping.skill_id,
      question.exam_version_id,
      question.question_number,
      1.0 / count(*) over (partition by mapping.question_id) as weight
    from public.exam_question_skills mapping
    join public.exam_questions question on question.id = mapping.question_id
    where mapping.organization_id = p_organization_id
      and not question.is_cancelled
  )
  select
    sheet.class_id,
    sheet.student_id,
    question_skills.skill_id,
    sheet.exam_id,
    coalesce(max(exam.exam_date), max(result.confirmed_at)::date) as assessed_on,
    sum(case when result.result = 'correct' then question_skills.weight else 0 end) as correct,
    sum(question_skills.weight) as total,
    count(*)::integer as sample_size
  from public.answer_sheets sheet
  join public.exams exam on exam.id = sheet.exam_id and exam.deleted_at is null
  join public.confirmed_question_results result on result.answer_sheet_id = sheet.id
  join question_skills
    on question_skills.exam_version_id = sheet.exam_version_id
    and question_skills.question_number = result.question_number
  where sheet.organization_id = p_organization_id
    and sheet.status = 'confirmed'
    and sheet.deleted_at is null
    and result.result <> 'cancelled'
    and (p_class_id is null or sheet.class_id = p_class_id)
    and (p_student_id is null or sheet.student_id = p_student_id)
  group by sheet.class_id, sheet.student_id, question_skills.skill_id, sheet.exam_id;
$$;

revoke all on function public.student_skill_results(uuid, uuid, uuid) from public, anon;
grant execute on function public.student_skill_results(uuid, uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 10. Agregados da escola (sem identificar alunos). Grupos com menos de
--     p_min_group alunos são suprimidos para evitar reidentificação.
-- ---------------------------------------------------------------------------
create or replace function public.school_learning_overview(
  p_organization_id uuid,
  p_min_sample integer default 3,
  p_difficulty_below numeric default 50,
  p_min_group integer default 3
)
returns table (
  class_id uuid,
  class_name text,
  grade text,
  skill_id uuid,
  skill_name text,
  bncc_code text,
  students_assessed integer,
  average_percentage numeric,
  students_in_difficulty integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if not (select private.has_organization_access(p_organization_id)) then
    raise exception 'not a member of this organization';
  end if;
  if not exists (
    select 1 from public.organizations where id = p_organization_id and kind = 'school'
  ) then
    raise exception 'school overview is only available for schools';
  end if;

  return query
  with question_skills as (
    select
      mapping.skill_id,
      question.exam_version_id,
      question.question_number,
      1.0 / count(*) over (partition by mapping.question_id) as weight
    from public.exam_question_skills mapping
    join public.exam_questions question on question.id = mapping.question_id
    where mapping.organization_id = p_organization_id
      and not question.is_cancelled
  ),
  per_student as (
    select
      sheet.class_id,
      sheet.student_id,
      question_skills.skill_id,
      sum(case when result.result = 'correct' then question_skills.weight else 0 end) as correct,
      sum(question_skills.weight) as total,
      count(*) as sample_size
    from public.answer_sheets sheet
    join public.exams exam on exam.id = sheet.exam_id and exam.deleted_at is null
    join public.confirmed_question_results result on result.answer_sheet_id = sheet.id
    join question_skills
      on question_skills.exam_version_id = sheet.exam_version_id
      and question_skills.question_number = result.question_number
    where sheet.organization_id = p_organization_id
      and sheet.status = 'confirmed'
      and sheet.deleted_at is null
      and result.result <> 'cancelled'
    group by sheet.class_id, sheet.student_id, question_skills.skill_id
  ),
  grouped as (
    select
      per_student.class_id,
      per_student.skill_id,
      count(*) filter (where per_student.sample_size >= p_min_sample)::integer as assessed,
      avg(per_student.correct / nullif(per_student.total, 0) * 100)
        filter (where per_student.sample_size >= p_min_sample) as average_percentage,
      count(*) filter (
        where per_student.sample_size >= p_min_sample
          and per_student.correct / nullif(per_student.total, 0) * 100 < p_difficulty_below
      )::integer as in_difficulty
    from per_student
    group by per_student.class_id, per_student.skill_id
  )
  select
    cls.id,
    cls.name,
    cls.grade,
    skill.id,
    skill.name,
    skill.bncc_code,
    grouped.assessed,
    round(grouped.average_percentage, 1),
    grouped.in_difficulty
  from grouped
  join public.classes cls on cls.id = grouped.class_id and cls.deleted_at is null
  join public.learning_skills skill on skill.id = grouped.skill_id
  where grouped.assessed >= p_min_group;
end;
$$;

revoke all on function public.school_learning_overview(uuid, integer, numeric, integer) from public, anon;
grant execute on function public.school_learning_overview(uuid, integer, numeric, integer) to authenticated;

commit;
