-- 001_init.sql: GoldenHour OS Core Schema + RLS + Realtime

create extension if not exists "pgcrypto";

-- ============================================================================
-- 1. HOSPITALS (Real locations + explicitly labeled SIMULATED operational data)
-- ============================================================================
create table if not exists public.hospitals (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,                       -- e.g. 'HOSP-NH44-ASTER-CMI'
  name text not null,
  corridor text not null check (corridor in ('NH-44', 'NH-48', 'YELAHANKA-LOCAL', 'LINK-ROAD')),
  address text not null,
  lat double precision not null,
  lng double precision not null,
  coord_verified boolean not null default false,   -- Flag for manual pin check

  -- SIMULATED operational fields (UI must render a SIMULATED badge)
  is_simulated_status boolean not null default true,
  sim_trauma_level int not null check (sim_trauma_level in (1, 2, 3)),
  sim_pm_rahat_status text not null check (
    sim_pm_rahat_status in ('DESIGNATED', 'LITE', 'NON_DESIGNATED')
  ),
  sim_er_load_pct int not null default 50 check (sim_er_load_pct between 0 and 100),
  sim_icu_beds_available int not null default 2 check (sim_icu_beds_available >= 0),
  sim_capabilities jsonb not null default '{
    "ct_scan": false,
    "neurosurgery": false,
    "blood_bank": false,
    "ot_24x7": false
  }'::jsonb,

  updated_at timestamptz not null default now()
);

-- ============================================================================
-- 2. INCIDENTS (EMT Triage + Routing Decision + Offline Sync Deduplication)
-- ============================================================================
create table if not exists public.incidents (
  id uuid primary key default gen_random_uuid(),
  incident_code text unique not null,              -- e.g. 'GH-2026-0042'
  client_offline_id text unique,                   -- Idempotency key for offline queue sync
  source_mode text not null default 'live' check (
    source_mode in ('live', 'simulated_crash', 'offline_sync', 'sms_fallback')
  ),

  -- Location
  crash_lat double precision not null,
  crash_lng double precision not null,
  corridor_zone text not null,                     -- Matches precomputed corridor route keys
  location_label text not null,

  -- Deterministic Triage Inputs (AVPU + Bleeding + Airway + Mechanism)
  avpu text not null check (avpu in ('A', 'V', 'P', 'U')),
  bleeding text not null check (bleeding in ('NONE', 'CONTROLLED', 'SEVERE_UNCONTROLLED')),
  airway text not null check (airway in ('CLEAR', 'COMPROMISED', 'OBSTRUCTED')),
  mechanism text not null check (
    mechanism in ('LOW_SPEED_FALL', 'TWO_WHEELER_MODERATE', 'HIGH_SPEED_COLLISION', 'EJECTION_OR_ROLLOVER', 'PEDESTRIAN_STRUCK')
  ),

  -- Deterministic Triage Outputs
  triage_level text not null check (triage_level in ('L1', 'L2', 'L3')),
  triage_score int not null,
  triage_reasons text[] not null default '{}',
  sms_payload text not null,                       -- Compact rural SMS fallback string

  -- Dispatch & Routing State
  status text not null default 'triaged' check (
    status in ('triaged', 'dispatched', 'en_route', 'handed_over')
  ),
  selected_hospital_id uuid references public.hospitals(id),
  nearest_hospital_id uuid references public.hospitals(id),
  recommended_etdc_min numeric(5,1),
  nearest_etdc_min numeric(5,1),
  routing_snapshot jsonb not null default '[]'::jsonb,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- 3. HANDOVERS (PM-RAHAT-Style Mock Pre-Arrival Packet — NOT real e-DAR)
-- ============================================================================
create table if not exists public.handovers (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid unique not null references public.incidents(id) on delete cascade,
  hospital_id uuid not null references public.hospitals(id),

  packet_type text not null default 'PM_RAHAT_MOCK_PACKET',
  is_mock boolean not null default true,           -- Explicitly marks non-e-DAR mock
  eta_minutes numeric(5,1) not null,
  mock_packet_payload jsonb not null,
  pre_arrival_checklist jsonb not null default '[
    {"id": "trauma_bay", "label": "Clear Trauma Bay", "done": false},
    {"id": "blood_bank", "label": "Alert Blood Bank / Crossmatch", "done": false},
    {"id": "ct_standby", "label": "CT / Imaging Standby", "done": false},
    {"id": "rahat_desk", "label": "Prep PM-RAHAT Mock Intake Desk", "done": false}
  ]'::jsonb,

  acknowledged_by_er boolean not null default false,
  acknowledged_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Indexes
create index if not exists idx_incidents_status on public.incidents(status);
create index if not exists idx_incidents_created_at on public.incidents(created_at desc);
create index if not exists idx_handovers_hospital_id on public.handovers(hospital_id);

-- Auto-update updated_at trigger
create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger trg_hospitals_updated before update on public.hospitals
  for each row execute function public.set_updated_at();
create trigger trg_incidents_updated before update on public.incidents
  for each row execute function public.set_updated_at();
create trigger trg_handovers_updated before update on public.handovers
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 4. ROW-LEVEL SECURITY (RLS)
-- ============================================================================
alter table public.hospitals enable row level security;
alter table public.incidents enable row level security;
alter table public.handovers enable row level security;

-- Public read-only for dashboard + Supabase Realtime subscriptions
create policy "anon_select_hospitals" on public.hospitals
  for select to anon, authenticated using (true);

create policy "anon_select_incidents" on public.incidents
  for select to anon, authenticated using (true);

create policy "anon_select_handovers" on public.handovers
  for select to anon, authenticated using (true);

-- Note: INSERT/UPDATE/DELETE are intentionally blocked for `anon`.
-- All mutations execute inside Next.js API Route Handlers using SUPABASE_SERVICE_ROLE_KEY.

-- ============================================================================
-- 5. SUPABASE REALTIME PUBLICATION
-- ============================================================================
alter publication supabase_realtime add table public.hospitals;
alter publication supabase_realtime add table public.incidents;
alter publication supabase_realtime add table public.handovers;
