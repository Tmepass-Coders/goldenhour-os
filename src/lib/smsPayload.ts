import type {
  AirwayState,
  AvpuState,
  BleedingState,
  CrashMechanism,
  DecodedSmsPayload,
  SmsPayloadInput,
  TriageLevel,
} from '../types';

const BLEEDING_TO_CODE: Record<BleedingState, string> = {
  NONE: 'N',
  CONTROLLED: 'C',
  SEVERE_UNCONTROLLED: 'S',
};

const CODE_TO_BLEEDING: Record<string, BleedingState> = {
  N: 'NONE',
  C: 'CONTROLLED',
  S: 'SEVERE_UNCONTROLLED',
};

const AIRWAY_TO_CODE: Record<AirwayState, string> = {
  CLEAR: 'C',
  COMPROMISED: 'M',
  OBSTRUCTED: 'O',
};

const CODE_TO_AIRWAY: Record<string, AirwayState> = {
  C: 'CLEAR',
  M: 'COMPROMISED',
  O: 'OBSTRUCTED',
};

const MECHANISM_TO_CODE: Record<CrashMechanism, string> = {
  LOW_SPEED_FALL: '0',
  TWO_WHEELER_MODERATE: '1',
  HIGH_SPEED_COLLISION: '2',
  PEDESTRIAN_STRUCK: '3',
  EJECTION_OR_ROLLOVER: '4',
};

const CODE_TO_MECHANISM: Record<string, CrashMechanism> = {
  '0': 'LOW_SPEED_FALL',
  '1': 'TWO_WHEELER_MODERATE',
  '2': 'HIGH_SPEED_COLLISION',
  '3': 'PEDESTRIAN_STRUCK',
  '4': 'EJECTION_OR_ROLLOVER',
};

const VALID_AVPU = new Set<AvpuState>(['A', 'V', 'P', 'U']);
const VALID_LEVELS = new Set<TriageLevel>(['L1', 'L2', 'L3']);

/**
 * Encodes crash triage + GPS into a single-segment (<160 char GSM-7) SMS fallback string:
 * Format: GH1|<incidentCode>|<lat>,<lng>|<L1|L2|L3>|<avpu><bleed><airway><mech>|<hospCode|NONE>
 */
export function encodeSmsPayload(input: SmsPayloadInput): string {
  const safeCode = input.incidentCode.replace(/\|/g, '-').trim();
  const latStr = input.lat.toFixed(4);
  const lngStr = input.lng.toFixed(4);
  const flags =
    input.triageInput.avpu +
    BLEEDING_TO_CODE[input.triageInput.bleeding] +
    AIRWAY_TO_CODE[input.triageInput.airway] +
    MECHANISM_TO_CODE[input.triageInput.mechanism];
  const hosp = input.recommendedHospitalCode
    ? input.recommendedHospitalCode.replace(/\|/g, '-').trim()
    : 'NONE';

  return `GH1|${safeCode}|${latStr},${lngStr}|${input.triageLevel}|${flags}|${hosp}`;
}

export function decodeSmsPayload(raw: string): DecodedSmsPayload {
  const trimmed = raw.trim();
  const parts = trimmed.split('|');

  if (parts.length !== 6) {
    throw new Error(`Invalid SMS payload: expected 6 pipe-delimited fields, got ${parts.length}.`);
  }

  const [version, incidentCode, coords, levelStr, flags, hospStr] = parts;

  if (version !== 'GH1') {
    throw new Error(`Unsupported SMS payload version: ${version}`);
  }
  if (!incidentCode) {
    throw new Error('Missing incident code in SMS payload.');
  }

  const coordinateFields = coords.split(',');
  const [latStr, lngStr] = coordinateFields;
  const lat = latStr?.trim() ? Number(latStr) : Number.NaN;
  const lng = lngStr?.trim() ? Number(lngStr) : Number.NaN;
  if (coordinateFields.length !== 2 || !Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    throw new Error(`Invalid coordinates in SMS payload: ${coords}`);
  }

  if (!VALID_LEVELS.has(levelStr as TriageLevel)) {
    throw new Error(`Invalid triage level in SMS payload: ${levelStr}`);
  }

  if (flags.length !== 4) {
    throw new Error(`Invalid compact triage flags: ${flags}`);
  }

  const avpu = flags[0] as AvpuState;
  const bleeding = CODE_TO_BLEEDING[flags[1]];
  const airway = CODE_TO_AIRWAY[flags[2]];
  const mechanism = CODE_TO_MECHANISM[flags[3]];

  if (!VALID_AVPU.has(avpu) || !bleeding || !airway || !mechanism) {
    throw new Error(`Unrecognized triage flag characters in: ${flags}`);
  }

  return {
    version: 'GH1',
    incidentCode,
    lat,
    lng,
    triageLevel: levelStr as TriageLevel,
    triageInput: { avpu, bleeding, airway, mechanism },
    recommendedHospitalCode: hospStr === 'NONE' || !hospStr ? null : hospStr,
  };
}
