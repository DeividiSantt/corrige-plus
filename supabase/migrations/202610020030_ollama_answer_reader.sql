begin;

alter table public.detected_answers
  drop constraint if exists detected_answers_reader_source_check,
  add constraint detected_answers_reader_source_check
    check (reader_source in ('opencv', 'openai', 'ollama'));

alter table public.processing_files
  drop constraint if exists processing_files_reader_source_check,
  add constraint processing_files_reader_source_check
    check (reader_source is null or reader_source in ('opencv', 'openai', 'ollama'));

commit;
