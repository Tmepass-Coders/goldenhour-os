import type { CrashPreset } from '../types';

export const AVALAHALLI_DEMO_PRESET: CrashPreset = {
  id: 'l1_head_injury',
  name: '3. L1 Head Injury (Avalahalli — Avoids L3 Transfer)',
  description:
    'Unresponsive rider near Avalahalli; bypasses geographically closest L3 local clinic to reach L1 neuro-capable PM-RAHAT hospital.',
  crashLat: 13.1365,
  crashLng: 77.5646,
  locationLabel: 'Avalahalli Main Rd / Yelahanka Link, Bengaluru',
  trafficRegime: 'FREE_FLOW',
  triageInput: {
    avpu: 'U',
    bleeding: 'CONTROLLED',
    airway: 'COMPROMISED',
    mechanism: 'HIGH_SPEED_COLLISION',
  },
};

/**
 * Six deterministic "Simulate Highway Crash" presets along the Bengaluru North/Northwest
 * corridor (Avalahalli / Yelahanka / NH-44 / NH-48) and an adjacent rural dead zone.
 *
 * Avalahalli reference coordinates (13.1365, 77.5646):
 * Source: Housing.com — https://housing.com/pin-code/avalahalli-bangalore-pin-code-560049
 */
export const CRASH_PRESETS: CrashPreset[] = [
  {
    id: 'urban_rush_hour',
    name: '1. Urban Rush Hour (NH-44 Hebbal)',
    description:
      'Peak-hour moderate two-wheeler crash near Hebbal Flyover; tests traffic multiplier and moderate L2 trauma matching.',
    crashLat: 13.048,
    crashLng: 77.592,
    locationLabel: 'NH-44 Hebbal Flyover Approach, Bengaluru',
    trafficRegime: 'PEAK_CONGESTION',
    triageInput: {
      avpu: 'V',
      bleeding: 'CONTROLLED',
      airway: 'CLEAR',
      mechanism: 'TWO_WHEELER_MODERATE',
    },
  },
  {
    id: 'rural_dead_zone',
    name: '2. Rural Dead Zone (Doddaballapur Rd — Offline + Fallback)',
    description:
      'High-speed collision >10 km outside precomputed corridor anchors; triggers Haversine fallback, offline queue, and SMS payload.',
    crashLat: 13.262,
    crashLng: 77.542,
    locationLabel: 'SH-9 Rural Stretch near Doddaballapur (Low-Signal Zone)',
    trafficRegime: 'FREE_FLOW',
    simulateOffline: true,
    triageInput: {
      avpu: 'P',
      bleeding: 'CONTROLLED',
      airway: 'CLEAR',
      mechanism: 'HIGH_SPEED_COLLISION',
    },
  },
  AVALAHALLI_DEMO_PRESET,
  {
    id: 'nearest_hospital_full',
    name: '4. Nearest L1 Hospital Full (NH-44 Kogilu Cross Diversion)',
    description:
      'Severe bleeding crash next to Sparsh Yelahanka (L1), but Sparsh is simulated at 100% ER load and 0 ICU beds — triggers dynamic diversion.',
    crashLat: 13.106,
    crashLng: 77.604,
    locationLabel: 'NH-44 Kogilu Cross, Yelahanka',
    trafficRegime: 'MODERATE',
    triageInput: {
      avpu: 'V',
      bleeding: 'SEVERE_UNCONTROLLED',
      airway: 'CLEAR',
      mechanism: 'HIGH_SPEED_COLLISION',
    },
    hospitalOverrides: [
      {
        code: 'HOSP-NH44-SPARSH-YEL',
        sim_er_load_pct: 100,
        sim_icu_beds_available: 0,
      },
    ],
  },
  {
    id: 'pedestrian_struck',
    name: '5. Pedestrian Struck (NH-48 Chikkabanavara — Additive L1)',
    description:
      'Pedestrian struck with voice-only response and controlled bleeding (score 7 -> L1 without a single red flag); bypasses nearest L2 to L1.',
    crashLat: 13.071,
    crashLng: 77.508,
    locationLabel: 'NH-48 / Hesarghatta Link, Chikkabanavara',
    trafficRegime: 'MODERATE',
    triageInput: {
      avpu: 'V',
      bleeding: 'CONTROLLED',
      airway: 'CLEAR',
      mechanism: 'PEDESTRIAN_STRUCK',
    },
  },
  {
    id: 'low_severity_l3',
    name: '6. Low-Severity L3 Fall (Avalahalli — Local Stabilization)',
    description:
      'Alert patient with minor low-speed fall (score 0 -> L3); verifies engine routes to local L3 hospital without unnecessary bypass.',
    crashLat: 13.1365,
    crashLng: 77.5646,
    locationLabel: 'Avalahalli Junction, Yelahanka New Town',
    trafficRegime: 'FREE_FLOW',
    triageInput: {
      avpu: 'A',
      bleeding: 'NONE',
      airway: 'CLEAR',
      mechanism: 'LOW_SPEED_FALL',
    },
  },
];
