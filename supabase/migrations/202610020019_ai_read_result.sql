begin;

-- Temporary, tenant-scoped AI transcription for the batch report only.
-- This is deliberately separate from answer_sheets and detected_answers.
alter table public.processing_files
  add column if not exists ai_read_result jsonb;

comment on column public.processing_files.ai_read_result is
  'Temporary OpenAI visual reading for batch PDF export. Never treated as an official student result.';

commit;
