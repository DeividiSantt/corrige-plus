begin;

create table public.learning_skills (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 180),
  normalized_name text not null,
  bncc_code text check (bncc_code is null or char_length(btrim(bncc_code)) between 2 and 40),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  unique (id, organization_id),
  unique (organization_id, normalized_name),
  check (normalized_name = lower(btrim(name)))
);

create table public.exam_question_skills (
  question_id uuid not null references public.exam_questions(id) on delete cascade,
  skill_id uuid not null,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  primary key (question_id, skill_id),
  foreign key (skill_id, organization_id)
    references public.learning_skills(id, organization_id) on delete cascade
);

create index exam_question_skills_skill_idx on public.exam_question_skills(skill_id, question_id);
alter table public.learning_skills enable row level security;
alter table public.exam_question_skills enable row level security;

create policy learning_skills_select_members
on public.learning_skills for select to authenticated
using ((select private.has_organization_access(organization_id)));

create policy learning_skills_insert_members
on public.learning_skills for insert to authenticated
with check (
  (select private.has_organization_access(organization_id))
  and created_by = (select auth.uid())
);

create policy exam_question_skills_select_authorized
on public.exam_question_skills for select to authenticated
using (
  exists (
    select 1
    from public.exam_questions question
    join public.exam_versions version on version.id = question.exam_version_id
    join public.exams exam on exam.id = version.exam_id
    where question.id = exam_question_skills.question_id
      and exam.organization_id = exam_question_skills.organization_id
      and (exam.created_by = (select auth.uid())
        or (select private.has_organization_role(exam.organization_id, array['organization_admin']::public.user_role[])))
  )
);

create policy exam_question_skills_insert_authorized
on public.exam_question_skills for insert to authenticated
with check (
  created_by = (select auth.uid())
  and exists (
    select 1
    from public.exam_questions question
    join public.exam_versions version on version.id = question.exam_version_id
    join public.exams exam on exam.id = version.exam_id
    where question.id = exam_question_skills.question_id
      and exam.organization_id = exam_question_skills.organization_id
      and (exam.created_by = (select auth.uid())
        or (select private.has_organization_role(exam.organization_id, array['organization_admin']::public.user_role[])))
  )
);

create policy exam_question_skills_delete_authorized
on public.exam_question_skills for delete to authenticated
using (
  exists (
    select 1
    from public.exam_questions question
    join public.exam_versions version on version.id = question.exam_version_id
    join public.exams exam on exam.id = version.exam_id
    where question.id = exam_question_skills.question_id
      and exam.organization_id = exam_question_skills.organization_id
      and (exam.created_by = (select auth.uid())
        or (select private.has_organization_role(exam.organization_id, array['organization_admin']::public.user_role[])))
  )
);

create table public.confirmed_question_results (
  answer_sheet_id uuid not null,
  organization_id uuid not null,
  question_number smallint not null check (question_number between 1 and 50),
  result text not null check (result in ('correct', 'incorrect', 'blank', 'multiple', 'cancelled')),
  confirmed_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (answer_sheet_id, question_number),
  foreign key (answer_sheet_id, organization_id)
    references public.answer_sheets(id, organization_id) on delete cascade
);

create index confirmed_question_results_org_idx
  on public.confirmed_question_results(organization_id, answer_sheet_id, question_number);
alter table public.confirmed_question_results enable row level security;

create policy confirmed_question_results_select_authorized
on public.confirmed_question_results for select to authenticated
using (
  exists (
    select 1
    from public.answer_sheets sheet
    join public.exams exam on exam.id = sheet.exam_id
    where sheet.id = confirmed_question_results.answer_sheet_id
      and sheet.organization_id = confirmed_question_results.organization_id
      and sheet.deleted_at is null
      and (exam.created_by = (select auth.uid())
        or (select private.has_organization_role(sheet.organization_id, array['organization_admin']::public.user_role[])))
  )
);

grant select, insert on public.learning_skills to authenticated;
grant select, insert, delete on public.exam_question_skills to authenticated;
grant select on public.confirmed_question_results to authenticated;

create or replace function private.audit_confirmed_question_result_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.result is distinct from new.result and (select auth.uid()) is not null then
    insert into public.result_change_history (
      organization_id,
      answer_sheet_id,
      changed_by,
      change_type,
      previous_value,
      new_value
    ) values (
      new.organization_id,
      new.answer_sheet_id,
      (select auth.uid()),
      'answer',
      jsonb_build_object('question_number', new.question_number, 'result', old.result),
      jsonb_build_object('question_number', new.question_number, 'result', new.result)
    );
  end if;
  return new;
end;
$$;

create trigger confirmed_question_results_audit
after update on public.confirmed_question_results
for each row execute function private.audit_confirmed_question_result_change();

create or replace function private.capture_confirmed_question_results()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  expected_count integer;
  actual_count integer;
  matched_count integer;
  has_uncertain boolean;
begin
  if new.status <> 'confirmed' or old.status = 'confirmed' or new.deleted_at is not null then
    return new;
  end if;

  if (select auth.uid()) is null or not exists (
    select 1 from public.exams exam
    where exam.id = new.exam_id
      and (exam.created_by = (select auth.uid())
        or (select private.has_organization_role(new.organization_id, array['organization_admin']::public.user_role[])))
  ) then
    raise exception 'not authorized to confirm learning results';
  end if;

  select count(*) into expected_count
  from public.exam_questions question
  where question.exam_version_id = new.exam_version_id;

  select count(*), coalesce(bool_or(answer.result = 'uncertain'), false)
    into actual_count, has_uncertain
  from public.detected_answers answer
  where answer.answer_sheet_id = new.id;

  select count(*) into matched_count
  from public.detected_answers answer
  join public.exam_questions question
    on question.exam_version_id = new.exam_version_id
    and question.question_number = answer.question_number
  where answer.answer_sheet_id = new.id;

  if expected_count = 0 or actual_count <> expected_count or matched_count <> expected_count or has_uncertain then
    raise exception 'all question results must be resolved before confirmation';
  end if;

  if exists (
    select 1 from public.review_items review
    where review.answer_sheet_id = new.id and review.status = 'pending'
  ) then
    raise exception 'pending review items must be resolved before confirmation';
  end if;

  insert into public.confirmed_question_results (
    answer_sheet_id, organization_id, question_number, result
  )
  select
    new.id,
    new.organization_id,
    question.question_number,
    case when question.is_cancelled then 'cancelled' else answer.result::text end
  from public.detected_answers answer
  join public.exam_questions question
    on question.exam_version_id = new.exam_version_id
    and question.question_number = answer.question_number
  where answer.answer_sheet_id = new.id
  on conflict (answer_sheet_id, question_number) do update
  set result = excluded.result,
      updated_at = now()
  where public.confirmed_question_results.result is distinct from excluded.result;

  return new;
end;
$$;

create trigger answer_sheet_capture_learning_results
after update of status on public.answer_sheets
for each row execute function private.capture_confirmed_question_results();

revoke all on function private.audit_confirmed_question_result_change() from public, anon, authenticated;
revoke all on function private.capture_confirmed_question_results() from public, anon, authenticated;

create or replace function public.resolve_manual_answer_review(
  p_answer_sheet_id uuid,
  p_review_item_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_organization_id uuid;
  v_exam_version_id uuid;
  v_remaining_reviews integer;
  v_correct integer;
  v_incorrect integer;
  v_blank integer;
  v_cancelled integer;
  v_score numeric(8,3);
begin
  if (select auth.uid()) is null then
    raise exception 'authentication required';
  end if;

  select sheet.organization_id, sheet.exam_version_id
    into v_organization_id, v_exam_version_id
  from public.answer_sheets sheet
  join public.exams exam on exam.id = sheet.exam_id
  where sheet.id = p_answer_sheet_id
    and sheet.deleted_at is null
    and (exam.created_by = (select auth.uid())
      or (select private.has_organization_role(sheet.organization_id, array['organization_admin']::public.user_role[])));

  if v_organization_id is null then
    raise exception 'answer sheet not found or unauthorized';
  end if;

  update public.review_items
  set status = 'resolved', resolved_at = now(), resolved_by = (select auth.uid())
  where id = p_review_item_id
    and answer_sheet_id = p_answer_sheet_id
    and organization_id = v_organization_id
    and status = 'pending';
  if not found then
    raise exception 'review item is no longer pending';
  end if;

  select count(*) into v_remaining_reviews
  from public.review_items
  where answer_sheet_id = p_answer_sheet_id and status = 'pending';

  select
    count(*) filter (where answer.result = 'correct'),
    count(*) filter (where answer.result in ('incorrect', 'multiple')),
    count(*) filter (where answer.result = 'blank'),
    count(*) filter (where question.is_cancelled or answer.result = 'cancelled'),
    coalesce(sum(question.score_value) filter (where answer.result = 'correct' and not question.is_cancelled), 0)
    into v_correct, v_incorrect, v_blank, v_cancelled, v_score
  from public.detected_answers answer
  join public.exam_questions question
    on question.exam_version_id = v_exam_version_id
    and question.question_number = answer.question_number
  where answer.answer_sheet_id = p_answer_sheet_id;

  update public.answer_sheets
  set score = v_score,
      correct_answers = v_correct,
      incorrect_answers = v_incorrect,
      blank_answers = v_blank,
      invalidated_answers = v_cancelled,
      review_required = v_remaining_reviews > 0,
      status = case when v_remaining_reviews > 0 then 'review_required'::public.answer_sheet_status else 'confirmed'::public.answer_sheet_status end,
      result_status = case when v_remaining_reviews > 0 then 'review_required'::public.result_status else 'manually_changed'::public.result_status end,
      manually_changed = true,
      processed_at = now(),
      updated_at = now()
  where id = p_answer_sheet_id and organization_id = v_organization_id;

  return v_remaining_reviews = 0;
end;
$$;

revoke all on function public.resolve_manual_answer_review(uuid, uuid) from public, anon;
grant execute on function public.resolve_manual_answer_review(uuid, uuid) to authenticated;

create or replace function public.save_exam_question_skills(
  p_exam_version_id uuid,
  p_mappings jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_organization_id uuid;
  v_exam_id uuid;
  v_question jsonb;
  v_skill jsonb;
  v_question_id uuid;
  v_skill_id uuid;
  v_name text;
  v_bncc_code text;
begin
  if (select auth.uid()) is null then
    raise exception 'authentication required';
  end if;

  select exam.organization_id, exam.id
    into v_organization_id, v_exam_id
  from public.exam_versions version
  join public.exams exam on exam.id = version.exam_id
  where version.id = p_exam_version_id
    and (exam.created_by = (select auth.uid())
      or (select private.has_organization_role(exam.organization_id, array['organization_admin']::public.user_role[])));

  if v_exam_id is null then
    raise exception 'exam version not found or unauthorized';
  end if;
  if jsonb_typeof(p_mappings) <> 'array' then
    raise exception 'question mappings must be an array';
  end if;
  if jsonb_array_length(p_mappings) <> (
    select count(*) from public.exam_questions where exam_version_id = p_exam_version_id
  ) or exists (
    select 1
    from jsonb_array_elements(p_mappings) as mapping(value)
    group by value ->> 'questionNumber'
    having count(*) > 1
  ) then
    raise exception 'provide exactly one mapping entry for every question';
  end if;

  delete from public.exam_question_skills mapping
  using public.exam_questions question
  where mapping.question_id = question.id
    and question.exam_version_id = p_exam_version_id;

  for v_question in select value from jsonb_array_elements(p_mappings)
  loop
    select id into v_question_id
    from public.exam_questions
    where exam_version_id = p_exam_version_id
      and question_number = (v_question ->> 'questionNumber')::smallint;
    if v_question_id is null then
      raise exception 'question not found in this exam version';
    end if;
    if jsonb_typeof(v_question -> 'skills') <> 'array' then
      raise exception 'question skills must be an array';
    end if;

    for v_skill in select value from jsonb_array_elements(v_question -> 'skills')
    loop
      v_name := btrim(v_skill ->> 'name');
      v_bncc_code := nullif(btrim(v_skill ->> 'bnccCode'), '');
      if v_name is null or char_length(v_name) not between 2 and 180
        or (v_bncc_code is not null and char_length(v_bncc_code) > 40) then
        raise exception 'invalid skill name or BNCC code';
      end if;

      insert into public.learning_skills (organization_id, name, normalized_name, bncc_code, created_by)
      values (v_organization_id, v_name, lower(v_name), v_bncc_code, (select auth.uid()))
      on conflict (organization_id, normalized_name) do update
      set bncc_code = coalesce(excluded.bncc_code, public.learning_skills.bncc_code)
      returning id into v_skill_id;

      insert into public.exam_question_skills (question_id, skill_id, organization_id, created_by)
      values (v_question_id, v_skill_id, v_organization_id, (select auth.uid()))
      on conflict do nothing;
    end loop;
  end loop;
end;
$$;

revoke all on function public.save_exam_question_skills(uuid, jsonb) from public, anon;
grant execute on function public.save_exam_question_skills(uuid, jsonb) to authenticated;

commit;
