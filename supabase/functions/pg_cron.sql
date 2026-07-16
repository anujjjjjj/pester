-- Pester — schedule the nag engine (spec §4: escalation runs on a cron).
-- Runs nag-scheduler every 15 minutes via pg_net -> the edge function URL.
--
-- Requires the pg_cron + pg_net extensions (enabled in 0001_init.sql; on hosted
-- Supabase also enable them under Dashboard → Database → Extensions).
--
-- The scheduler bearer is the service_role key (it must bypass RLS to read every
-- pair's due tasks). We keep it in Vault instead of inlining it, so the cron job
-- body carries NO secret and this file is safe to commit.
--
-- ── RUN ONCE, in order, in the SQL editor ──────────────────────────────────
-- STEP 1 — store the service_role key in Vault (Settings → API → service_role).
--   Run this line alone, then clear it from your editor history:
--
--     select vault.create_secret('<SERVICE_ROLE_KEY>', 'nag_scheduler_bearer');
--
--   (Rotate later with:
--     select vault.update_secret(
--       (select id from vault.secrets where name = 'nag_scheduler_bearer'),
--       '<NEW_SERVICE_ROLE_KEY>');)
--
-- STEP 2 — schedule the job (everything below). No secret appears here; it reads
-- the bearer from Vault at fire time. Project ref hjcubnfwmcmanqvluxjy is public.
-- Re-runnable: it unschedules any existing job of the same name first.
-- ---------------------------------------------------------------------------

select cron.unschedule('pester-nag-scheduler')
where exists (select 1 from cron.job where jobname = 'pester-nag-scheduler');

select cron.schedule(
  'pester-nag-scheduler',
  '*/15 * * * *',                       -- every 15 minutes
  $$
  select net.http_post(
    url     := 'https://hjcubnfwmcmanqvluxjy.supabase.co/functions/v1/nag-scheduler',
    headers := jsonb_build_object(
                 'Content-Type',  'application/json',
                 'Authorization', 'Bearer ' || (
                   select decrypted_secret
                   from vault.decrypted_secrets
                   where name = 'nag_scheduler_bearer'
                 )
               ),
    body    := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);

-- Inspect:
--   select jobname, schedule, active from cron.job;
--   select * from cron.job_run_details order by start_time desc limit 20;
