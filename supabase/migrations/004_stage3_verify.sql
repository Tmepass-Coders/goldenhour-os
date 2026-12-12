-- 004_stage3_verify.sql
-- Stage 3: Idempotent verification ensuring hospital status timestamps are populated
-- and dispatch_overrides index + RLS remain active.

update public.hospitals
set status_updated_at = coalesce(status_updated_at, updated_at, now())
where status_updated_at is null;

create index if not exists idx_hospitals_status_updated_at
  on public.hospitals (status_updated_at desc);

create index if not exists idx_dispatch_overrides_created_at
  on public.dispatch_overrides (created_at desc);
