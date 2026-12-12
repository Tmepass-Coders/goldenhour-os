-- 003_stage2_public_reports.sql
-- Stage 2: Allow 'public_report' in incidents.source_mode and add partial index
-- for fast <=10-minute open-incident duplicate-merge lookups.
-- Preserves all Stage 1 tightened RLS policies (zero anon table access).

alter table public.incidents
  drop constraint if exists incidents_source_mode_check;

alter table public.incidents
  add constraint incidents_source_mode_check check (
    source_mode in ('live', 'public_report', 'simulated_crash', 'offline_sync', 'sms_fallback')
  );

create index if not exists idx_incidents_open_recent
  on public.incidents (created_at desc)
  where status in ('triaged', 'dispatched', 'en_route');
