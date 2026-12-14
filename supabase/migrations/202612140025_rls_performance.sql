-- Desempenho das políticas de RLS: em vez de chamar uma função por linha
-- (has_organization_access(organization_id), is_class_teacher(class_id)...),
-- calcula uma vez por consulta a lista de instituições/turmas do usuário e
-- compara com "= any(...)". Mesmas regras de acesso; contagens caíram de
-- ~60–105 ms para ~2 ms com algumas centenas de linhas.
begin;

create or replace function private.my_active_organization_ids()
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select case when private.is_platform_admin()
    then (select coalesce(array_agg(id), '{}') from public.organizations)
    else (select coalesce(array_agg(organization_id), '{}') from public.organization_memberships
          where user_id = (select auth.uid()) and status = 'active')
  end;
$$;

create or replace function private.my_admin_organization_ids()
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select case when private.is_platform_admin()
    then (select coalesce(array_agg(id), '{}') from public.organizations)
    else (select coalesce(array_agg(organization_id), '{}') from public.organization_memberships
          where user_id = (select auth.uid()) and status = 'active' and role = 'organization_admin')
  end;
$$;

create or replace function private.my_linked_class_ids()
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(link.class_id), '{}')
  from public.class_teachers link
  join public.organization_memberships membership
    on membership.organization_id = link.organization_id
    and membership.user_id = link.user_id
    and membership.status = 'active'
  where link.user_id = (select auth.uid());
$$;

revoke all on function private.my_active_organization_ids() from public, anon;
revoke all on function private.my_admin_organization_ids() from public, anon;
revoke all on function private.my_linked_class_ids() from public, anon;
grant execute on function private.my_active_organization_ids() to authenticated;
grant execute on function private.my_admin_organization_ids() to authenticated;
grant execute on function private.my_linked_class_ids() to authenticated;

-- Membro inativo perde acesso (mesma regra, avaliada uma vez por consulta).
do $$
declare
  v_table text;
begin
  foreach v_table in array array[
    'classes', 'students', 'exams', 'answer_sheets', 'processing_batches',
    'exam_classes', 'confirmed_question_results'
  ] loop
    execute format('drop policy if exists %I on public.%I', v_table || '_require_active_membership', v_table);
    execute format(
      'create policy %I on public.%I as restrictive for all to authenticated
         using (organization_id = any ((select private.my_active_organization_ids())::uuid[]))
         with check (organization_id = any ((select private.my_active_organization_ids())::uuid[]))',
      v_table || '_require_active_membership', v_table
    );
  end loop;
end $$;

-- Leitura para professores vinculados.
drop policy if exists classes_select_linked_teacher on public.classes;
create policy classes_select_linked_teacher
on public.classes for select to authenticated
using (id = any ((select private.my_linked_class_ids())::uuid[]));

drop policy if exists students_select_linked_teacher on public.students;
create policy students_select_linked_teacher
on public.students for select to authenticated
using (class_id = any ((select private.my_linked_class_ids())::uuid[]));

drop policy if exists answer_sheets_select_linked_teacher on public.answer_sheets;
create policy answer_sheets_select_linked_teacher
on public.answer_sheets for select to authenticated
using (class_id = any ((select private.my_linked_class_ids())::uuid[]));

drop policy if exists exam_classes_select_linked_teacher on public.exam_classes;
create policy exam_classes_select_linked_teacher
on public.exam_classes for select to authenticated
using (class_id = any ((select private.my_linked_class_ids())::uuid[]));

-- Folhas de resposta: criador da prova ou coordenação (regra equivalente à
-- anterior; a checagem de coordenação deixa de rodar por linha).
drop policy if exists answer_sheets_teacher_or_admin on public.answer_sheets;
create policy answer_sheets_teacher_or_admin
on public.answer_sheets for all to authenticated
using (
  organization_id = any ((select private.my_admin_organization_ids())::uuid[])
  or exists (
    select 1 from public.exams
    where exams.id = answer_sheets.exam_id
      and exams.created_by = (select auth.uid())
  )
)
with check (
  organization_id = any ((select private.my_admin_organization_ids())::uuid[])
  or exists (
    select 1 from public.exams
    where exams.id = answer_sheets.exam_id
      and exams.created_by = (select auth.uid())
  )
);

commit;
