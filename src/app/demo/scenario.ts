import { AVALAHALLI_DEMO_PRESET } from '../../config/presets';
import { SEED_HOSPITALS } from '../../data/seedHospitals';
import { buildMockHandoverPacket } from '../../lib/mockHandover';
import { rankHospitalsForCrash } from '../../lib/routingEngine';
import { encodeSmsPayload } from '../../lib/smsPayload';
import type { HandoverRow, HospitalRow, IncidentRow } from '../../types/db';

export const DEMO_INCIDENT_CODE = 'GH-DEMO-001';
export const DEMO_PRESET = AVALAHALLI_DEMO_PRESET;

export const demoDecision = rankHospitalsForCrash({
  ...DEMO_PRESET,
  hospitals: SEED_HOSPITALS,
});

const { triage, recommendedHospital, nearestHospital } = demoDecision;

export function createDemoIncident(createdAt: string): IncidentRow {
  const { crashLat, crashLng, locationLabel, triageInput } = DEMO_PRESET;
  return {
    id: DEMO_INCIDENT_CODE,
    incident_code: DEMO_INCIDENT_CODE,
    client_offline_id: null,
    source_mode: 'simulated_crash',
    crash_lat: crashLat,
    crash_lng: crashLng,
    corridor_zone: demoDecision.matchedZoneId ?? 'FALLBACK',
    location_label: locationLabel,
    avpu: triageInput.avpu,
    bleeding: triageInput.bleeding,
    airway: triageInput.airway,
    mechanism: triageInput.mechanism,
    triage_level: triage.level,
    triage_score: triage.score,
    triage_reasons: triage.reasons,
    sms_payload: encodeSmsPayload({
      incidentCode: DEMO_INCIDENT_CODE,
      lat: crashLat,
      lng: crashLng,
      triageLevel: triage.level,
      triageInput,
      recommendedHospitalCode: recommendedHospital.hospital.code,
    }),
    status: 'triaged',
    dispatcher_confirmation_required: false,
    selected_hospital_id: null,
    nearest_hospital_id: nearestHospital.hospital.code,
    recommended_etdc_min: recommendedHospital.etdcMin,
    nearest_etdc_min: nearestHospital.etdcMin,
    report_count: 1,
    escalation_log: [],
    routing_snapshot: [],
    created_at: createdAt,
    updated_at: createdAt,
  };
}

export function createDemoHandover(incident: IncidentRow, dispatchedAt: string): {
  hospital: HospitalRow;
  handover: HandoverRow;
} {
  const hospital: HospitalRow = {
    ...recommendedHospital.hospital,
    id: recommendedHospital.hospital.code,
    status_updated_at: dispatchedAt,
    updated_at: dispatchedAt,
  };
  return {
    hospital,
    handover: {
      id: incident.id,
      incident_id: incident.id,
      hospital_id: hospital.id,
      packet_type: 'PM_RAHAT_MOCK_PACKET',
      is_mock: true,
      eta_minutes: recommendedHospital.travelEtaMin,
      mock_packet_payload: buildMockHandoverPacket(incident, hospital, dispatchedAt, recommendedHospital),
      pre_arrival_checklist: [
        { id: 'trauma_bay', label: 'Clear Trauma Bay', done: false },
        { id: 'blood_bank', label: 'Alert Blood Bank / Crossmatch', done: false },
        { id: 'ct_standby', label: 'CT / Imaging Standby', done: false },
        { id: 'rahat_desk', label: 'Prep PM-RAHAT Mock Intake Desk', done: false },
      ],
      acknowledged_by_er: false,
      acknowledged_at: null,
      created_at: dispatchedAt,
      updated_at: dispatchedAt,
    },
  };
}
