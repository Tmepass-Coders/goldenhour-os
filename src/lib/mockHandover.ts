import type { HospitalRecord, HospitalRouteEvaluation } from '../types';
import type { IncidentRow, MockHandoverPacket } from '../types/db';

export function buildMockHandoverPacket(
  incident: IncidentRow,
  targetHospital: HospitalRecord,
  dispatchedAtIso: string,
  selectedEval?: HospitalRouteEvaluation
): MockHandoverPacket {
  return {
    disclaimer:
      'PM-RAHAT-STYLE MOCK HANDOVER PACKET FOR PROTOTYPE DEMO — NOT CONNECTED TO OFFICIAL e-DAR OR NHA SYSTEMS.',
    packet_version: 'PM_RAHAT_MOCK_V1',
    incident_code: incident.incident_code,
    crash_timestamp_utc: incident.created_at,
    dispatched_at: dispatchedAtIso,
    crash_coordinates: {
      lat: incident.crash_lat,
      lng: incident.crash_lng,
    },
    location_label: incident.location_label,
    triage_summary: {
      level: incident.triage_level,
      score: incident.triage_score,
      avpu: incident.avpu,
      bleeding: incident.bleeding,
      airway: incident.airway,
      mechanism: incident.mechanism,
      reasons: incident.triage_reasons,
    },
    receiving_hospital: {
      code: targetHospital.code,
      name: targetHospital.name,
      sim_trauma_level: targetHospital.sim_trauma_level,
      effective_trauma_level:
        selectedEval?.effectiveTraumaLevel ?? targetHospital.sim_trauma_level,
      capability_downgraded: selectedEval?.capabilityDowngraded ?? false,
      missing_critical_assets: selectedEval?.missingCriticalAssets ?? [],
      sim_pm_rahat_status: targetHospital.sim_pm_rahat_status,
      status_label: 'SIMULATED',
    },
    mock_cashless_intake: {
      scheme_reference: 'PM-RAHAT (MOCK PRE-ARRIVAL PACKET — NOT REAL e-DAR)',
      edar_verification_status: 'MOCK_PENDING_POLICE_VERIFICATION',
      sms_fallback_string: incident.sms_payload,
    },
  };
}
