-- 002_auth_and_upgrades.sql
-- Stage 1: Real Supabase Auth roles, official_profiles, incident_reports,
-- dispatch_overrides, hospital status_updated_at, and tightened RLS.

-- ============================================================================
-- 1. EXTEND EXISTING TABLES (HOSPITALS & INCIDENTS)
-- ============================================================================
alter table public.hospitals
  add column if not exists status_updated_at timestamptz not null default now();

alter table public.incidents
  add column if not exists report_count int not null default 1 check (report_count >= 1),
  add column if not exists escalation_log jsonb not null default '[]'::jsonb;

-- ============================================================================
-- 2. OFFICIAL PROFILES (Maps auth.users -> Institutional Role + Hospital Scope)
-- ============================================================================
create table if not exists public.official_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null,
  role text not null check (role in ('dispatch', 'er_desk', 'hospital_admin')),
  hospital_id uuid references public.hospitals(id) on delete restrict,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_official_hospital_scope check (
    (role = 'dispatch' and hospital_id is null) or
    (role in ('er_desk', 'hospital_admin') and hospital_id is not null)
  )
);

create index if not exists idx_official_profiles_role on public.official_profiles(role);
create index if not exists idx_official_profiles_hospital on public.official_profiles(hospital_id);

drop trigger if exists trg_official_profiles_updated on public.official_profiles;
create trigger trg_official_profiles_updated before update on public.official_profiles
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 3. INCIDENT REPORTS (Individual Public/EMT Reports + Duplicate Merge Audit)
--    Zero PII stored: only GPS, timestamp, coded triage inputs, and secret receipt token.
-- ============================================================================
create table if not exists public.incident_reports (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  report_code text unique not null,
  reporter_token text not null,
  client_offline_id text unique,
  source_mode text not null default 'public_report' check (
    source_mode in ('public_report', 'emt_live', 'simulated_crash', 'offline_sync', 'sms_fallback')
  ),
  language text not null default 'en' check (language in ('en', 'kn')),
  crash_lat double precision not null,
  crash_lng double precision not null,
  location_label text not null,
  avpu text not null check (avpu in ('A', 'V', 'P', 'U')),
  bleeding text not null check (bleeding in ('NONE', 'CONTROLLED', 'SEVERE_UNCONTROLLED')),
  airway text not null check (airway in ('CLEAR', 'COMPROMISED', 'OBSTRUCTED')),
  mechanism text not null check (
    mechanism in ('LOW_SPEED_FALL', 'TWO_WHEELER_MODERATE', 'HIGH_SPEED_COLLISION', 'EJECTION_OR_ROLLOVER', 'PEDESTRIAN_STRUCK')
  ),
  triage_level text not null check (triage_level in ('L1', 'L2', 'L3')),
  triage_score int not null,
  merged_into_existing boolean not null default false,
  triggered_escalation boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_incident_reports_incident_id on public.incident_reports(incident_id);
create index if not exists idx_incident_reports_created_at on public.incident_reports(created_at desc);

-- ============================================================================
-- 4. DISPATCH OVERRIDES (Human-in-the-Loop Audit Log for Non-#1 Hospital Choices)
-- ============================================================================
create table if not exists public.dispatch_overrides (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  dispatcher_user_id uuid not null references auth.users(id),
  recommended_hospital_id uuid not null references public.hospitals(id),
  chosen_hospital_id uuid not null references public.hospitals(id),
  recommended_etdc_min numeric(5,1) not null,
  chosen_etdc_min numeric(5,1) not null,
  reason_code text not null check (
    reason_code in ('ROAD_BLOCKED', 'HOSPITAL_DIVERSION_BY_PHONE', 'CLINICIAN_DIRECTIVE', 'AMBULANCE_PROXIMITY', 'OTHER')
  ),
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_dispatch_overrides_incident_id on public.dispatch_overrides(incident_id);

-- ============================================================================
-- 5. SECURITY-DEFINER RLS HELPERS (Avoid Recursive Policy Lookups)
-- ============================================================================
create or replace function public.current_official_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.official_profiles where user_id = auth.uid() limit 1;
$$;

create or replace function public.current_official_hospital_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select hospital_id from public.official_profiles where user_id = auth.uid() limit 1;
$$;

revoke all on function public.current_official_role() from public;
grant execute on function public.current_official_role() to authenticated;

revoke all on function public.current_official_hospital_id() from public;
grant execute on function public.current_official_hospital_id() to authenticated;

-- ============================================================================
-- 6. TIGHTENED ROW-LEVEL SECURITY (ZERO ANON TABLE ACCESS)
-- ============================================================================
alter table public.official_profiles enable row level security;
alter table public.incident_reports enable row level security;
alter table public.dispatch_overrides enable row level security;

-- Drop permissive Stage-0 anon policies
drop policy if exists "anon_select_hospitals" on public.hospitals;
drop policy if exists "anon_select_incidents" on public.incidents;
drop policy if exists "anon_select_handovers" on public.handovers;

-- Drop new policies if re-running migration safely
drop policy if exists "official_select_own_profile" on public.official_profiles;
drop policy if exists "officials_select_hospitals" on public.hospitals;
drop policy if exists "dispatch_select_all_incidents" on public.incidents;
drop policy if exists "er_desk_select_assigned_incidents" on public.incidents;
drop policy if exists "dispatch_select_all_handovers" on public.handovers;
drop policy if exists "er_desk_select_own_hospital_handovers" on public.handovers;
drop policy if exists "dispatch_select_incident_reports" on public.incident_reports;
drop policy if exists "dispatch_select_overrides" on public.dispatch_overrides;

-- 6a. official_profiles: authenticated user reads only their own profile
create policy "official_select_own_profile" on public.official_profiles
  for select to authenticated
  using (user_id = auth.uid());

-- 6b. hospitals: dispatch reads all 12; er_desk & hospital_admin read their own hospital
create policy "officials_select_hospitals" on public.hospitals
  for select to authenticated
  using (
    public.current_official_role() = 'dispatch'
    or (
      public.current_official_role() in ('er_desk', 'hospital_admin')
      and id = public.current_official_hospital_id()
    )
  );

-- 6c. incidents: dispatch reads all; er_desk reads only incidents assigned to their hospital;
--     hospital_admin & anon have ZERO direct access
create policy "dispatch_select_all_incidents" on public.incidents
  for select to authenticated
  using (public.current_official_role() = 'dispatch');

create policy "er_desk_select_assigned_incidents" on public.incidents
  for select to authenticated
  using (
    public.current_official_role() = 'er_desk'
    and selected_hospital_id = public.current_official_hospital_id()
  );

-- 6d. handovers: dispatch reads all; er_desk reads ONLY their hospital's handovers;
--     hospital_admin & anon have ZERO direct access
create policy "dispatch_select_all_handovers" on public.handovers
  for select to authenticated
  using (public.current_official_role() = 'dispatch');

create policy "er_desk_select_own_hospital_handovers" on public.handovers
  for select to authenticated
  using (
    public.current_official_role() = 'er_desk'
    and hospital_id = public.current_official_hospital_id()
  );

-- 6e. incident_reports: dispatch reads all; anon uses token-scoped API route only
create policy "dispatch_select_incident_reports" on public.incident_reports
  for select to authenticated
  using (public.current_official_role() = 'dispatch');

-- 6f. dispatch_overrides: dispatch reads all
create policy "dispatch_select_overrides" on public.dispatch_overrides
  for select to authenticated
  using (public.current_official_role() = 'dispatch');

-- All INSERT/UPDATE/DELETE remain blocked for both anon and authenticated clients;
-- mutations execute strictly through Next.js API Route Handlers after JWT + role verification.

-- ============================================================================
-- 7. REALTIME PUBLICATION FOR NEW TABLES
-- ============================================================================
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'incident_reports'
  ) then
    alter publication supabase_realtime add table public.incident_reports;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'dispatch_overrides'
  ) then
    alter publication supabase_realtime add table public.dispatch_overrides;
  end if;
end $$;
