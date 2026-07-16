-- Pester — schedule the nag engine (spec §4: escalation runs on a cron).
-- Runs nag-scheduler every 15 minutes via pg_net -> the edge function URL.
--
-- Requires the pg_cron + pg_net extensions (enabled in 0001_init.sql; on hosted
-- Supabase also enable them under Dashboard → Database → Extensions).
--
-- SETUP — replace the two placeholders below before running, e.g. in the SQL
-- editor. Do NOT commit real values:
--   * <PROJECT_REF>          your project ref, from the API settings page
--   * <SERVICE_ROLE_KEY>     the service_role key (Settings → API)
-- The service-role bearer lets the scheduler bypass RLS. Prefer storing it in
-- Vault and reading via vault.decrypted_secrets rather than inlining it.
--
-- Re-runnable: unschedule the old job first if it exists.

select cron.unschedule('pester-nag-scheduler')
where exists (select 1 from cron.job where jobname = 'pester-nag-scheduler');

select cron.schedule(
  'pester-nag-scheduler',
  '*/15 * * * *',                       -- every 15 minutes
  $$
  select net.http_post(
    url     := 'https://<PROJECT_REF>.supabase.co/functions/v1/nag-scheduler',
    headers := jsonb_build_object(
                 'Content-Type',  'application/json',
                 'Authorization', 'Bearer <SERVICE_ROLE_KEY>'
               ),
    body    := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);

-- Inspect runs:
--   select * from cron.job;
--   select * from cron.job_run_details order by start_time desc limit 20;
