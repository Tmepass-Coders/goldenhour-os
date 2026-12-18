import type {
  AirwayState,
  AvpuState,
  BleedingState,
  CrashMechanism,
  HospitalRecord,
  OfficialRole,
  TriageLevel,
} from './index';

export interface HospitalRow extends HospitalRecord {
  id: string;
  status_updated_at: string;
  updated_at: string;
}

export interface OfficialProfileRow {
  user_id: string;
  email: string;
  full_name: string;
  role: OfficialRole;
  hospital_id: string | null;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

export interface EscalationEntry {
  at: string;
  report_code: string;
  from_level: TriageLevel;
  to_level: TriageLevel;
  reason: string;
}

export interface IncidentRow {
  id: string;
  incident_code: string;
  client_offline_id: string | null;
  source_mode: 'live' | 'public_report' | 'simulated_crash' | 'offline_sync' | 'sms_fallback';
  crash_lat: number;
  crash_lng: number;
  corridor_zone: string;
  location_label: string;
  avpu: AvpuState;
  bleeding: BleedingState;
  airway: AirwayState;
  mechanism: CrashMechanism;
  triage_level: TriageLevel;
  triage_score: number;
  triage_reasons: string[];
  sms_payload: string;
  status: 'triaged' | 'dispatched' | 'en_route' | 'handed_over' | 'dismissed';
  dispatcher_confirmation_required: boolean;
  selected_hospital_id: string | null;
  nearest_hospital_id: string | null;
  recommended_etdc_min: number | null;
  nearest_etdc_min: number | null;
  report_count: number;
  escalation_log: EscalationEntry[];
  routing_snapshot: Array<{
    hospital_id: string;
    hospital_code: string;
    hospital_name: string;
    etdc_min: number;
    travel_eta_min: number;
    distance_km: number;
    capability_match: boolean;
  }>;
  created_at: string;
  updated_at: string;
}

export interface IncidentReportRow {
  id: string;
  incident_id: string;
  report_code: string;
  reporter_token: string;
  client_offline_id: string | null;
  source_mode: 'public_report' | 'emt_live' | 'simulated_crash' | 'offline_sync' | 'sms_fallback';
  language: 'en' | 'kn' | 'hi';
  crash_lat: number;
  crash_lng: number;
  location_label: string;
  avpu: AvpuState;
  bleeding: BleedingState;
  airway: AirwayState;
  mechanism: CrashMechanism;
  triage_level: TriageLevel;
  triage_score: number;
  merged_into_existing: boolean;
  triggered_escalation: boolean;
  created_at: string;
}

export type OverrideReasonCode =
  | 'ROAD_BLOCKED'
  | 'HOSPITAL_DIVERSION_BY_PHONE'
  | 'CLINICIAN_DIRECTIVE'
  | 'AMBULANCE_PROXIMITY'
  | 'OTHER';

export interface DispatchOverrideRow {
  id: string;
  incident_id: string;
  dispatcher_user_id: string;
  recommended_hospital_id: string;
  chosen_hospital_id: string;
  recommended_etdc_min: number;
  chosen_etdc_min: number;
  reason_code: OverrideReasonCode;
  notes: string | null;
  created_at: string;
}

export interface ChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

export interface MockHandoverPacket {
  disclaimer: string;
  packet_version: 'PM_RAHAT_MOCK_V1';
  incident_code: string;
  crash_timestamp_utc: string;
  dispatched_at?: string;
  crash_coordinates: { lat: number; lng: number };
  location_label: string;
  triage_summary: {
    level: TriageLevel;
    score: number;
    avpu: AvpuState;
    bleeding: BleedingState;
    airway: AirwayState;
    mechanism: CrashMechanism;
    reasons: string[];
  };
  receiving_hospital: {
    code: string;
    name: string;
    sim_trauma_level: number;
    effective_trauma_level?: number;
    capability_downgraded?: boolean;
    missing_critical_assets?: string[];
    sim_pm_rahat_status: string;
    status_label: 'SIMULATED';
  };
  mock_cashless_intake: {
    scheme_reference: 'PM-RAHAT (MOCK PRE-ARRIVAL PACKET — NOT REAL e-DAR)';
    edar_verification_status: 'MOCK_PENDING_POLICE_VERIFICATION';
    sms_fallback_string: string;
  };
}

export interface HandoverRow {
  id: string;
  incident_id: string;
  hospital_id: string;
  packet_type: string;
  is_mock: boolean;
  eta_minutes: number;
  mock_packet_payload: MockHandoverPacket;
  pre_arrival_checklist: ChecklistItem[];
  acknowledged_by_er: boolean;
  acknowledged_at: string | null;
  created_at: string;
  updated_at: string;
}
