-- Teste de permissões da migration 202612120023_class_teachers_school_learning.
-- Rode com: docker exec -i supabase_db_corrige-plus psql -U postgres -v ON_ERROR_STOP=1 < supabase/tests/class_teachers_rls.sql
-- Tudo roda numa transação e é desfeito no final.
begin;

-- Usuários --------------------------------------------------------------------
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('c0c0c0c0-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'coord@t.test', '{"full_name":"Coordenação"}', now(), now()),
  ('a0a0a0a0-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ta@t.test', '{"full_name":"Prof A"}', now(), now()),
  ('b0b0b0b0-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'tb@t.test', '{"full_name":"Prof B"}', now(), now()),
  ('c1c1c1c1-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'tc@t.test', '{"full_name":"Prof C"}', now(), now()),
  ('d0d0d0d0-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'td@t.test', '{"full_name":"Prof D"}', now(), now()),
  ('e0e0e0e0-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'out@t.test', '{"full_name":"Outra escola"}', now(), now());

-- Escolas ----------------------------------------------------------------------
insert into public.organizations (id, name, slug, kind) values
  ('f1f1f1f1-0000-0000-0000-000000000001', 'Escola Teste', 'escola-teste-rls', 'school'),
  ('f1f1f1f1-0000-0000-0000-000000000002', 'Outra Escola', 'outra-escola-rls', 'school');

insert into public.organization_memberships (organization_id, user_id, full_name, role) values
  ('f1f1f1f1-0000-0000-0000-000000000001', 'c0c0c0c0-0000-0000-0000-000000000001', 'Coordenação', 'organization_admin'),
  ('f1f1f1f1-0000-0000-0000-000000000001', 'a0a0a0a0-0000-0000-0000-000000000001', 'Prof A', 'teacher'),
  ('f1f1f1f1-0000-0000-0000-000000000001', 'b0b0b0b0-0000-0000-0000-000000000001', 'Prof B', 'teacher'),
  ('f1f1f1f1-0000-0000-0000-000000000001', 'c1c1c1c1-0000-0000-0000-000000000001', 'Prof C', 'teacher'),
  ('f1f1f1f1-0000-0000-0000-000000000001', 'd0d0d0d0-0000-0000-0000-000000000001', 'Prof D', 'teacher'),
  ('f1f1f1f1-0000-0000-0000-000000000002', 'e0e0e0e0-0000-0000-0000-000000000001', 'Outra', 'organization_admin');

-- Turmas, alunos, prova e resultados (como postgres) ---------------------------
insert into public.classes (id, organization_id, name, grade, school_year, shift, created_by) values
  ('f2f2f2f2-0000-0000-0000-00000000000a', 'f1f1f1f1-0000-0000-0000-000000000001', '5A', '5º ano', 2026, 'morning', 'a0a0a0a0-0000-0000-0000-000000000001'),
  ('f2f2f2f2-0000-0000-0000-00000000000d', 'f1f1f1f1-0000-0000-0000-000000000001', '5D', '5º ano', 2026, 'morning', 'd0d0d0d0-0000-0000-0000-000000000001');

insert into public.students (id, organization_id, class_id, registration_number, full_name) values
  ('f3f3f3f3-0000-0000-0000-000000000001', 'f1f1f1f1-0000-0000-0000-000000000001', 'f2f2f2f2-0000-0000-0000-00000000000a', 'R1', 'Aluno Um'),
  ('f3f3f3f3-0000-0000-0000-000000000002', 'f1f1f1f1-0000-0000-0000-000000000001', 'f2f2f2f2-0000-0000-0000-00000000000a', 'R2', 'Aluno Dois'),
  ('f3f3f3f3-0000-0000-0000-000000000003', 'f1f1f1f1-0000-0000-0000-000000000001', 'f2f2f2f2-0000-0000-0000-00000000000a', 'R3', 'Aluno Tres'),
  ('f3f3f3f3-0000-0000-0000-000000000004', 'f1f1f1f1-0000-0000-0000-000000000001', 'f2f2f2f2-0000-0000-0000-00000000000d', 'R4', 'Aluno Quatro');

insert into public.exams (id, organization_id, class_id, title, subject, total_questions, total_score, created_by, exam_date) values
  ('f4f4f4f4-0000-0000-0000-000000000001', 'f1f1f1f1-0000-0000-0000-000000000001', 'f2f2f2f2-0000-0000-0000-00000000000a', 'Prova 1', 'Matemática', 3, 3, 'a0a0a0a0-0000-0000-0000-000000000001', '2026-03-01'),
  ('f4f4f4f4-0000-0000-0000-000000000002', 'f1f1f1f1-0000-0000-0000-000000000001', 'f2f2f2f2-0000-0000-0000-00000000000a', 'Prova 2', 'Matemática', 3, 3, 'a0a0a0a0-0000-0000-0000-000000000001', '2026-04-01');

insert into public.exam_versions (id, exam_id, name, code) values
  ('f5f5f5f5-0000-0000-0000-000000000001', 'f4f4f4f4-0000-0000-0000-000000000001', 'Versão A', 'A'),
  ('f5f5f5f5-0000-0000-0000-000000000002', 'f4f4f4f4-0000-0000-0000-000000000002', 'Versão A', 'A');

insert into public.exam_questions (id, exam_version_id, question_number, correct_answer, score_value)
select gen_random_uuid(), version_id, n, 'A', 1
from (values ('f5f5f5f5-0000-0000-0000-000000000001'::uuid), ('f5f5f5f5-0000-0000-0000-000000000002'::uuid)) as v(version_id),
  generate_series(1, 3) as n;

insert into public.learning_skills (id, organization_id, name, normalized_name, bncc_code, created_by) values
  ('f6f6f6f6-0000-0000-0000-000000000001', 'f1f1f1f1-0000-0000-0000-000000000001', 'Somar frações', 'somar frações', 'EF05MA07', 'a0a0a0a0-0000-0000-0000-000000000001');

insert into public.exam_question_skills (question_id, skill_id, organization_id, created_by)
select id, 'f6f6f6f6-0000-0000-0000-000000000001', 'f1f1f1f1-0000-0000-0000-000000000001', 'a0a0a0a0-0000-0000-0000-000000000001'
from public.exam_questions where exam_version_id = 'f5f5f5f5-0000-0000-0000-000000000001';

insert into public.answer_sheets (id, organization_id, exam_id, exam_version_id, class_id, student_id, status) values
  ('f7f7f7f7-0000-0000-0000-000000000001', 'f1f1f1f1-0000-0000-0000-000000000001', 'f4f4f4f4-0000-0000-0000-000000000001', 'f5f5f5f5-0000-0000-0000-000000000001', 'f2f2f2f2-0000-0000-0000-00000000000a', 'f3f3f3f3-0000-0000-0000-000000000001', 'confirmed'),
  ('f7f7f7f7-0000-0000-0000-000000000002', 'f1f1f1f1-0000-0000-0000-000000000001', 'f4f4f4f4-0000-0000-0000-000000000001', 'f5f5f5f5-0000-0000-0000-000000000001', 'f2f2f2f2-0000-0000-0000-00000000000a', 'f3f3f3f3-0000-0000-0000-000000000002', 'confirmed'),
  ('f7f7f7f7-0000-0000-0000-000000000003', 'f1f1f1f1-0000-0000-0000-000000000001', 'f4f4f4f4-0000-0000-0000-000000000001', 'f5f5f5f5-0000-0000-0000-000000000001', 'f2f2f2f2-0000-0000-0000-00000000000a', 'f3f3f3f3-0000-0000-0000-000000000003', 'confirmed');

-- Aluno 1 acerta tudo, aluno 2 erra tudo, aluno 3 acerta uma.
insert into public.confirmed_question_results (answer_sheet_id, organization_id, question_number, result)
select sheet, 'f1f1f1f1-0000-0000-0000-000000000001', n,
  case
    when sheet = 'f7f7f7f7-0000-0000-0000-000000000001' then 'correct'
    when sheet = 'f7f7f7f7-0000-0000-0000-000000000003' and n = 1 then 'correct'
    else 'incorrect'
  end
from (values ('f7f7f7f7-0000-0000-0000-000000000001'::uuid), ('f7f7f7f7-0000-0000-0000-000000000002'::uuid), ('f7f7f7f7-0000-0000-0000-000000000003'::uuid)) as s(sheet),
  generate_series(1, 3) as n;

-- Backfill/trigger: criadores já constam em class_teachers.
do $$ begin
  if (select count(*) from public.class_teachers where organization_id = 'f1f1f1f1-0000-0000-0000-000000000001') <> 2 then
    raise exception 'FALHA: trigger de criador não vinculou as turmas';
  end if;
end $$;

-- Coordenação vincula o Prof B à turma 5A (via RLS) -----------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c0c0c0c0-0000-0000-0000-000000000001","role":"authenticated"}', true);
insert into public.class_teachers (class_id, user_id, organization_id, created_by)
values ('f2f2f2f2-0000-0000-0000-00000000000a', 'b0b0b0b0-0000-0000-0000-000000000001', 'f1f1f1f1-0000-0000-0000-000000000001', 'c0c0c0c0-0000-0000-0000-000000000001');
do $$ begin
  if (select count(*) from public.classes where organization_id = 'f1f1f1f1-0000-0000-0000-000000000001') <> 2 then raise exception 'FALHA: coordenação deveria ver 2 turmas'; end if;
  if (select count(*) from public.student_skill_results('f1f1f1f1-0000-0000-0000-000000000001')) <> 3 then raise exception 'FALHA: coordenação deveria ver 3 linhas de resultado'; end if;
  if (select count(*) from public.audit_logs where action = 'class_teacher_linked') < 1 then raise exception 'FALHA: vínculo não auditado'; end if;
end $$;

-- Prof B (vinculado): lê a turma, não edita ----------------------------------
select set_config('request.jwt.claims', '{"sub":"b0b0b0b0-0000-0000-0000-000000000001","role":"authenticated"}', true);
do $$
declare v_count integer;
begin
  if (select count(*) from public.classes where id = 'f2f2f2f2-0000-0000-0000-00000000000a') <> 1 then raise exception 'FALHA: B deveria ver a turma 5A'; end if;
  if (select count(*) from public.classes where id = 'f2f2f2f2-0000-0000-0000-00000000000d') <> 0 then raise exception 'FALHA: B não deveria ver a turma 5D'; end if;
  if (select count(*) from public.students where class_id = 'f2f2f2f2-0000-0000-0000-00000000000a') <> 3 then raise exception 'FALHA: B deveria ver 3 alunos'; end if;
  if (select count(*) from public.exams where id = 'f4f4f4f4-0000-0000-0000-000000000001') <> 1 then raise exception 'FALHA: B deveria ver a prova'; end if;
  if (select count(*) from public.confirmed_question_results) <> 9 then raise exception 'FALHA: B deveria ver 9 resultados'; end if;
  if (select count(*) from public.student_skill_results('f1f1f1f1-0000-0000-0000-000000000001', 'f2f2f2f2-0000-0000-0000-00000000000a')) <> 3 then raise exception 'FALHA: B deveria ver 3 linhas no mapa'; end if;
  update public.students set full_name = 'Alterado' where id = 'f3f3f3f3-0000-0000-0000-000000000001';
  get diagnostics v_count = row_count;
  if v_count <> 0 then raise exception 'FALHA: B não deveria editar alunos'; end if;
  delete from public.class_teachers where user_id = 'b0b0b0b0-0000-0000-0000-000000000001';
  get diagnostics v_count = row_count;
  if v_count <> 0 then raise exception 'FALHA: B não deveria remover vínculos'; end if;
end $$;

-- Prof C (sem vínculo): só agregados ------------------------------------------
select set_config('request.jwt.claims', '{"sub":"c1c1c1c1-0000-0000-0000-000000000001","role":"authenticated"}', true);
do $$
declare v_row record;
begin
  if (select count(*) from public.classes where organization_id = 'f1f1f1f1-0000-0000-0000-000000000001') <> 0 then raise exception 'FALHA: C não deveria ver turmas'; end if;
  if (select count(*) from public.students where organization_id = 'f1f1f1f1-0000-0000-0000-000000000001') <> 0 then raise exception 'FALHA: C não deveria ver alunos'; end if;
  if (select count(*) from public.confirmed_question_results) <> 0 then raise exception 'FALHA: C não deveria ver resultados'; end if;
  if (select count(*) from public.student_skill_results('f1f1f1f1-0000-0000-0000-000000000001')) <> 0 then raise exception 'FALHA: C não deveria ver o mapa por aluno'; end if;
  select * into v_row from public.school_learning_overview('f1f1f1f1-0000-0000-0000-000000000001');
  if v_row.students_assessed <> 3 or v_row.students_in_difficulty <> 2 or round(v_row.average_percentage) <> 44 then
    raise exception 'FALHA: agregado da escola inesperado: %', row_to_json(v_row);
  end if;
  begin
    insert into public.class_teachers (class_id, user_id, organization_id, created_by)
    values ('f2f2f2f2-0000-0000-0000-00000000000a', 'c1c1c1c1-0000-0000-0000-000000000001', 'f1f1f1f1-0000-0000-0000-000000000001', 'c1c1c1c1-0000-0000-0000-000000000001');
    raise exception 'FALHA: C não deveria se vincular sozinho';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.set_organization_member_access('f1f1f1f1-0000-0000-0000-000000000001', 'a0a0a0a0-0000-0000-0000-000000000001', 'organization_admin', 'active');
    raise exception 'FALHA: C não deveria mudar papéis';
  exception when raise_exception then
    if sqlerrm like 'FALHA%' then raise; end if;
  end;
end $$;

-- Grupo mínimo: com p_min_group = 4 a turma de 3 alunos some.
do $$ begin
  if (select count(*) from public.school_learning_overview('f1f1f1f1-0000-0000-0000-000000000001', 3, 50, 4)) <> 0 then raise exception 'FALHA: grupo pequeno deveria ser suprimido'; end if;
end $$;

-- Outra escola: nada ------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"e0e0e0e0-0000-0000-0000-000000000001","role":"authenticated"}', true);
do $$ begin
  if (select count(*) from public.classes where organization_id = 'f1f1f1f1-0000-0000-0000-000000000001') <> 0 then raise exception 'FALHA: outra escola vê turmas'; end if;
  begin
    perform public.school_learning_overview('f1f1f1f1-0000-0000-0000-000000000001');
    raise exception 'FALHA: outra escola acessou agregados';
  exception when raise_exception then
    if sqlerrm like 'FALHA%' then raise; end if;
  end;
end $$;

-- Prof A copia habilidades da Prova 1 para a Prova 2 ----------------------------
select set_config('request.jwt.claims', '{"sub":"a0a0a0a0-0000-0000-0000-000000000001","role":"authenticated"}', true);
do $$ begin
  if public.copy_exam_question_skills('f5f5f5f5-0000-0000-0000-000000000001', 'f5f5f5f5-0000-0000-0000-000000000002') <> 3 then raise exception 'FALHA: cópia deveria criar 3 vínculos'; end if;
end $$;

-- Prof B não pode copiar para a prova de A --------------------------------------
select set_config('request.jwt.claims', '{"sub":"b0b0b0b0-0000-0000-0000-000000000001","role":"authenticated"}', true);
do $$ begin
  begin
    perform public.copy_exam_question_skills('f5f5f5f5-0000-0000-0000-000000000001', 'f5f5f5f5-0000-0000-0000-000000000002');
    raise exception 'FALHA: B copiou para prova que não é dele';
  exception when raise_exception then
    if sqlerrm like 'FALHA%' then raise; end if;
  end;
end $$;

-- Prof D vê a própria turma; coordenação desativa; D perde acesso ---------------
select set_config('request.jwt.claims', '{"sub":"d0d0d0d0-0000-0000-0000-000000000001","role":"authenticated"}', true);
do $$ begin
  if (select count(*) from public.classes where id = 'f2f2f2f2-0000-0000-0000-00000000000d') <> 1 then raise exception 'FALHA: D deveria ver a própria turma'; end if;
end $$;

select set_config('request.jwt.claims', '{"sub":"c0c0c0c0-0000-0000-0000-000000000001","role":"authenticated"}', true);
select public.set_organization_member_access('f1f1f1f1-0000-0000-0000-000000000001', 'd0d0d0d0-0000-0000-0000-000000000001', 'teacher', 'inactive');
do $$ begin
  begin
    perform public.set_organization_member_access('f1f1f1f1-0000-0000-0000-000000000001', 'c0c0c0c0-0000-0000-0000-000000000001', 'teacher', 'active');
    raise exception 'FALHA: coordenação alterou o próprio acesso';
  exception when raise_exception then
    if sqlerrm like 'FALHA%' then raise; end if;
  end;
end $$;

select set_config('request.jwt.claims', '{"sub":"d0d0d0d0-0000-0000-0000-000000000001","role":"authenticated"}', true);
do $$ begin
  if (select count(*) from public.classes where id = 'f2f2f2f2-0000-0000-0000-00000000000d') <> 0 then raise exception 'FALHA: D desativado ainda vê a turma'; end if;
  if (select count(*) from public.students where class_id = 'f2f2f2f2-0000-0000-0000-00000000000d') <> 0 then raise exception 'FALHA: D desativado ainda vê alunos'; end if;
end $$;

reset role;
select 'OK: todos os testes de permissão passaram' as resultado;
rollback;
