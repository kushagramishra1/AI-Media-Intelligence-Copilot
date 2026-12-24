-- Run as project owner after migrations, Vault setup and enabling pg_net and pg_cron.
-- Reserve this schema for the suite. Never put secrets in cron.job or the trigger body.
begin;
create or replace function media_suite.wake_consumer()
returns void language plpgsql security definer set search_path = '' as $$
declare
  endpoint text;
  secret text;
begin
  select decrypted_secret into endpoint from vault.decrypted_secrets where name='media_suite_origin';
  select decrypted_secret into secret from vault.decrypted_secrets where name='media_suite_cron';
  if endpoint is null or endpoint !~ '^https://[a-zA-Z0-9.-]+$'
     or secret is null or length(secret)<32 then
    raise exception 'Check AI Media Intelligence Copilot Vault configuration';
  end if;
  perform net.http_post(url:=endpoint||'/api/internal/consume',
    headers:=jsonb_build_object('Authorization','Bearer '||secret,'Content-Type','application/json'),
    body:='{}'::jsonb,timeout_milliseconds:=300000);
end;
$$;
revoke all on function media_suite.wake_consumer() from public, anon, authenticated;
create or replace function media_suite.on_queued()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if to_regclass('pgmq.q_media_suite_jobs') is not null then
    perform pgmq.send('media_suite_jobs',jsonb_build_object('run',new.id));
  end if;
  perform media_suite.wake_consumer();
  return new;
exception when others then
  -- The committed run itself stays in the queue for Cron.
  raise warning 'Consumer notification deferred to Cron';
  return new;
end;
$$;
revoke all on function media_suite.on_queued() from public, anon, authenticated;
create or replace trigger wake_media_suite after insert or update of status on media_suite.runs
for each row when (new.status='queued') execute function media_suite.on_queued();
select cron.schedule('media-suite-recovery','* * * * *',
  $job$select media_suite.wake_consumer()
    where exists(select 1 from media_suite.runs where status='queued'
      or (status='running' and lease<extract(epoch from now())))
    or exists(select 1 from media_suite.schedules where enabled=1 and due<=extract(epoch from now()));$job$);
commit;
