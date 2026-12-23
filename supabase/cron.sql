-- Run once in Supabase SQL Editor with Cron enabled.
create extension if not exists pg_cron;
select cron.schedule('imdee-release','* * * * *','select public.release_expired_orders()');
