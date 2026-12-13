-- Agenda a limpeza diária das fotos de cartões com retenção vencida.
-- A URL da função e o segredo ficam no Vault (fora do código):
--   select vault.create_secret('<segredo>', 'cleanup_secret');
--   select vault.create_secret('https://<ref>.supabase.co/functions/v1/cleanup-temporary-files', 'cleanup_function_url');
-- Sem esses segredos (ex.: ambiente local) o job não faz nada.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

create or replace function private.run_storage_cleanup()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'cleanup_function_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'cleanup_secret';
  if v_url is null or v_secret is null then
    return;
  end if;
  -- Duas chamadas cobrem até ~1.600 arquivos por dia; o restante segue no dia seguinte.
  perform net.http_post(
    url := v_url,
    headers := jsonb_build_object('Authorization', 'Bearer ' || v_secret),
    timeout_milliseconds := 150000
  );
  perform net.http_post(
    url := v_url,
    headers := jsonb_build_object('Authorization', 'Bearer ' || v_secret),
    timeout_milliseconds := 150000
  );
end;
$$;

revoke all on function private.run_storage_cleanup() from public, anon, authenticated;

-- Todo dia às 06:00 UTC (03:00 em Brasília).
select cron.schedule('cleanup-temporary-files', '0 6 * * *', 'select private.run_storage_cleanup()');
