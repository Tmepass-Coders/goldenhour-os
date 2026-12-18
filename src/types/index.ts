export type CorridorName = 'NH-44' | 'NH-48' | 'YELAHANKA-LOCAL' | 'LINK-ROAD';

export type TraumaLevelNum = 1 | 2 | 3;
export type TriageLevel = 'L1' | 'L2' | 'L3';

// PM-RAHAT defines Designated and Lite (stabilization + referral) hospital tiers.
// Source: NMC / MoHFW Circular (Nov 16, 2026) — https://nmc.org.in/whats-new/download/1886
export type PmRahatStatus = 'DESIGNATED' | 'LITE' | 'NON_DESIGNATED';

export type TrafficRegime = 'FREE_FLOW' | 'MODERATE' | 'PEAK_CONGESTION';

export type AvpuState = 'A' | 'V' | 'P' | 'U';
export type BleedingState = 'NONE' | 'CONTROLLED' | 'SEVERE_UNCONTROLLED';
export type AirwayState = 'CLEAR' | 'COMPROMISED' | 'OBSTRUCTED';
export type CrashMechanism =
  | 'LOW_SPEED_FALL'
  | 'TWO_WHEELER_MODERATE'
  | 'HIGH_SPEED_COLLISION'
  | 'PEDESTRIAN_STRUCK'
  | 'EJECTION_OR_ROLLOVER';

export type OfficialRole = 'dispatch' | 'er_desk' | 'hospital_admin';
export type ReportLanguage = 'en' | 'kn' | 'hi';
export type FreshnessStatus = 'FRESH' | 'STALE' | 'UNVERIFIED';

export interface HospitalCapabilities {
  ct_scan: boolean;
  neurosurgery: boolean;
  blood_bank: boolean;
  ot_24x7: boolean;
}

export interface HospitalRecord {
  id?: string;
  code: string;
  name: string;
  corridor: CorridorName;
  address: string;
  lat: number;
  lng: number;
  coord_verified: boolean;

  // All `sim_*` fields are SIMULATED for prototype demonstration and must carry a SIMULATED UI label.
  is_simulated_status: boolean;
  sim_trauma_level: TraumaLevelNum;
  sim_pm_rahat_status: PmRahatStatus;
  sim_er_load_pct: number;
  sim_icu_beds_available: number;
  sim_capabilities: HospitalCapabilities;
  status_updated_at?: string;
}

export interface TriageInput {
  avpu: AvpuState;
  bleeding: BleedingState;
  airway: AirwayState;
  mechanism: CrashMechanism;
}

export interface TriageResult {
  level: TriageLevel;
  requiredTraumaLevel: TraumaLevelNum;
  score: number;
  redFlagsTriggered: string[];
  reasons: string[];
}

export interface CongestionTier {
  maxLoadPct: number;
  penaltyMin: number;
}

export interface StalenessTier {
  maxAgeMinutes: number;
  penaltyMin: number;
  status: FreshnessStatus;
}

export interface EtdcPenalties {
  congestionPenaltyMinutes: readonly CongestionTier[];
  capabilityMismatchPenaltyMin: Record<TraumaLevelNum, Record<TraumaLevelNum, number>>;
  zeroIcuBedsPenaltyForL1Min: number;
  stalenessPenaltyMinutes: readonly StalenessTier[];
  pmRahatPenaltyMin: Record<PmRahatStatus, number>;
}

export interface RoutingConfig {
  fallback: {
    roadCircuityFactor: number;
    avgAmbulanceSpeedKmph: number;
    minTravelMinutes: number;
  };
  trafficMultipliers: Record<TrafficRegime, number>;
  penalties: EtdcPenalties;
  precomputedZoneMatchRadiusKm: number;
  l1MaxOperationalPenaltyMinutes: number;
  stabilizeFirst: {
    minL1TravelMinutes: number;
    maxStabilizationTravelMinutes: number;
  };
}

export type RouteSource = 'PRECOMPUTED_CORRIDOR' | 'HAVERSINE_FALLBACK';

export interface HospitalRouteEvaluation {
  hospital: HospitalRecord;
  routeSource: RouteSource;
  matchedZoneId: string | null;
  distanceKm: number;
  travelEtaMin: number;
  congestionPenaltyMin: number;
  capabilityPenaltyMin: number;
  zeroIcuPenaltyMin: number;
  stalenessPenaltyMin: number;
  pmRahatPenaltyMin: number;
  etdcMin: number;
  effectiveTraumaLevel: TraumaLevelNum;
  capabilityDowngraded: boolean;
  missingCriticalAssets: string[];
  statusAgeMinutes: number | null;
  freshnessStatus: FreshnessStatus;
  capabilityMatch: boolean;
  isOverloaded: boolean;
  explanation: string;
}

export interface StabilizeFirstAdvisory {
  stage1Hospital: HospitalRouteEvaluation;
  stage2Hospital: HospitalRouteEvaluation;
  reason: string;
}

export interface RoutingDecision {
  triage: TriageResult;
  trafficRegime: TrafficRegime;
  routeSource: RouteSource;
  matchedZoneId: string | null;
  nearestHospital: HospitalRouteEvaluation;
  recommendedHospital: HospitalRouteEvaluation;
  scoreOnlyHospital: HospitalRouteEvaluation;
  l1SafeguardOverridden: boolean;
  traumaTierWarning: string | null;
  rankedHospitals: HospitalRouteEvaluation[];
  etdcSavedMin: number;
  avoidedTransfer: boolean;
  recommendationSummary: string;
  stabilizeFirstAdvisory: StabilizeFirstAdvisory | null;
  warnings: string[];
}

export interface HospitalOverride {
  code: string;
  sim_er_load_pct?: number;
  sim_icu_beds_available?: number;
  sim_trauma_level?: TraumaLevelNum;
  sim_pm_rahat_status?: PmRahatStatus;
  sim_capabilities?: Partial<HospitalCapabilities>;
  status_updated_at?: string;
}

export interface CrashPreset {
  id: string;
  name: string;
  description: string;
  crashLat: number;
  crashLng: number;
  locationLabel: string;
  trafficRegime: TrafficRegime;
  triageInput: TriageInput;
  simulateOffline?: boolean;
  hospitalOverrides?: HospitalOverride[];
}

export interface SmsPayloadInput {
  incidentCode: string;
  lat: number;
  lng: number;
  triageLevel: TriageLevel;
  triageInput: TriageInput;
  recommendedHospitalCode?: string;
}

export interface DecodedSmsPayload {
  version: 'GH1';
  incidentCode: string;
  lat: number;
  lng: number;
  triageLevel: TriageLevel;
  triageInput: TriageInput;
  recommendedHospitalCode: string | null;
}

export interface OfflineIncidentPayload {
  clientOfflineId: string;
  createdAt: string;
  crashLat: number;
  crashLng: number;
  locationLabel: string;
  trafficRegime: TrafficRegime;
  triageInput: TriageInput;
  smsPayload: string;
  language?: ReportLanguage;
}

export interface QueuedIncidentItem {
  payload: OfflineIncidentPayload;
  attempts: number;
  lastError: string | null;
}
