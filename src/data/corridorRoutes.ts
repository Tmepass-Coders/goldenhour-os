export interface PrecomputedEdge {
  roadKm: number;
  baseMinutes: number; // ASSUMPTION: Free-flow ambulance estimate (multiplied by trafficRegime)
}

export interface CorridorZone {
  id: string;
  label: string;
  anchorLat: number;
  anchorLng: number;
  routes: Record<string, PrecomputedEdge>;
}

/**
 * Precomputed corridor lookup table removing dependency on external OSRM servers.
 * Road distances and free-flow base minutes are approximate corridor estimates for
 * prototype simulation (not live navigation telemetry).
 */
export const CORRIDOR_ZONES: CorridorZone[] = [
  {
    id: 'ZONE_AVALAHALLI',
    label: 'Avalahalli / Yelahanka New Town West',
    anchorLat: 13.1365,
    anchorLng: 77.5646,
    routes: {
      'HOSP-YEL-NAVACHETHANA': { roadKm: 5.0, baseMinutes: 8 },
      'HOSP-YEL-ESHA': { roadKm: 5.5, baseMinutes: 9 },
      'HOSP-YEL-GOVT': { roadKm: 7.0, baseMinutes: 11 },
      'HOSP-NH44-MANIPAL-YEL': { roadKm: 6.2, baseMinutes: 9 },
      'HOSP-NH44-SPARSH-YEL': { roadKm: 7.5, baseMinutes: 11 },
      'HOSP-NH44-ASTER-CMI': { roadKm: 12.5, baseMinutes: 18 },
      'HOSP-NH44-MANIPAL-HEB': { roadKm: 13.2, baseMinutes: 19 },
      'HOSP-NH44-BAPTIST': { roadKm: 15.0, baseMinutes: 22 },
      'HOSP-NH44-AKASH-DEV': { roadKm: 24.0, baseMinutes: 28 },
      'HOSP-LINK-RAMAIAH': { roadKm: 15.8, baseMinutes: 24 },
      'HOSP-NH48-SAPTHAGIRI': { roadKm: 13.0, baseMinutes: 20 },
      'HOSP-NH48-FORTIS-YESH': { roadKm: 16.2, baseMinutes: 25 },
    },
  },
  {
    id: 'ZONE_YELAHANKA_KOGILU',
    label: 'NH-44 Kogilu Cross / Yelahanka',
    anchorLat: 13.106,
    anchorLng: 77.604,
    routes: {
      'HOSP-YEL-NAVACHETHANA': { roadKm: 4.2, baseMinutes: 7 },
      'HOSP-YEL-ESHA': { roadKm: 5.0, baseMinutes: 8 },
      'HOSP-YEL-GOVT': { roadKm: 2.0, baseMinutes: 4 },
      'HOSP-NH44-MANIPAL-YEL': { roadKm: 1.5, baseMinutes: 3 },
      'HOSP-NH44-SPARSH-YEL': { roadKm: 0.9, baseMinutes: 3 },
      'HOSP-NH44-ASTER-CMI': { roadKm: 7.2, baseMinutes: 10 },
      'HOSP-NH44-MANIPAL-HEB': { roadKm: 7.8, baseMinutes: 11 },
      'HOSP-NH44-BAPTIST': { roadKm: 9.6, baseMinutes: 14 },
      'HOSP-NH44-AKASH-DEV': { roadKm: 21.5, baseMinutes: 24 },
      'HOSP-LINK-RAMAIAH': { roadKm: 11.8, baseMinutes: 18 },
      'HOSP-NH48-SAPTHAGIRI': { roadKm: 15.4, baseMinutes: 23 },
      'HOSP-NH48-FORTIS-YESH': { roadKm: 14.5, baseMinutes: 22 },
    },
  },
  {
    id: 'ZONE_NH44_HEBBAL',
    label: 'NH-44 Hebbal Flyover / Sahakar Nagar',
    anchorLat: 13.048,
    anchorLng: 77.592,
    routes: {
      'HOSP-YEL-NAVACHETHANA': { roadKm: 8.6, baseMinutes: 14 },
      'HOSP-YEL-ESHA': { roadKm: 8.2, baseMinutes: 13 },
      'HOSP-YEL-GOVT': { roadKm: 7.4, baseMinutes: 12 },
      'HOSP-NH44-MANIPAL-YEL': { roadKm: 8.8, baseMinutes: 13 },
      'HOSP-NH44-SPARSH-YEL': { roadKm: 8.1, baseMinutes: 12 },
      'HOSP-NH44-ASTER-CMI': { roadKm: 1.4, baseMinutes: 3 },
      'HOSP-NH44-MANIPAL-HEB': { roadKm: 0.8, baseMinutes: 3 },
      'HOSP-NH44-BAPTIST': { roadKm: 2.1, baseMinutes: 4 },
      'HOSP-NH44-AKASH-DEV': { roadKm: 28.5, baseMinutes: 32 },
      'HOSP-LINK-RAMAIAH': { roadKm: 4.8, baseMinutes: 8 },
      'HOSP-NH48-SAPTHAGIRI': { roadKm: 12.4, baseMinutes: 19 },
      'HOSP-NH48-FORTIS-YESH': { roadKm: 7.6, baseMinutes: 12 },
    },
  },
  {
    id: 'ZONE_NH48_CHIKKABANAVARA',
    label: 'NH-48 / Hesarghatta Link (Chikkabanavara)',
    anchorLat: 13.071,
    anchorLng: 77.508,
    routes: {
      'HOSP-YEL-NAVACHETHANA': { roadKm: 10.6, baseMinutes: 17 },
      'HOSP-YEL-ESHA': { roadKm: 9.8, baseMinutes: 16 },
      'HOSP-YEL-GOVT': { roadKm: 13.2, baseMinutes: 21 },
      'HOSP-NH44-MANIPAL-YEL': { roadKm: 14.5, baseMinutes: 22 },
      'HOSP-NH44-SPARSH-YEL': { roadKm: 15.2, baseMinutes: 23 },
      'HOSP-NH44-ASTER-CMI': { roadKm: 12.6, baseMinutes: 19 },
      'HOSP-NH44-MANIPAL-HEB': { roadKm: 13.0, baseMinutes: 20 },
      'HOSP-NH44-BAPTIST': { roadKm: 13.4, baseMinutes: 21 },
      'HOSP-NH44-AKASH-DEV': { roadKm: 33.5, baseMinutes: 42 },
      'HOSP-LINK-RAMAIAH': { roadKm: 9.8, baseMinutes: 15 },
      'HOSP-NH48-SAPTHAGIRI': { roadKm: 1.2, baseMinutes: 3 },
      'HOSP-NH48-FORTIS-YESH': { roadKm: 7.5, baseMinutes: 11 },
    },
  },
  {
    id: 'ZONE_NH48_YESHWANTHPUR',
    label: 'NH-48 Tumakuru Rd / Goraguntepalya',
    anchorLat: 13.03,
    anchorLng: 77.542,
    routes: {
      'HOSP-YEL-NAVACHETHANA': { roadKm: 12.4, baseMinutes: 20 },
      'HOSP-YEL-ESHA': { roadKm: 11.6, baseMinutes: 19 },
      'HOSP-YEL-GOVT': { roadKm: 13.8, baseMinutes: 22 },
      'HOSP-NH44-MANIPAL-YEL': { roadKm: 14.9, baseMinutes: 23 },
      'HOSP-NH44-SPARSH-YEL': { roadKm: 14.2, baseMinutes: 22 },
      'HOSP-NH44-ASTER-CMI': { roadKm: 8.4, baseMinutes: 13 },
      'HOSP-NH44-MANIPAL-HEB': { roadKm: 8.6, baseMinutes: 13 },
      'HOSP-NH44-BAPTIST': { roadKm: 7.4, baseMinutes: 12 },
      'HOSP-NH44-AKASH-DEV': { roadKm: 35.0, baseMinutes: 44 },
      'HOSP-LINK-RAMAIAH': { roadKm: 4.1, baseMinutes: 7 },
      'HOSP-NH48-SAPTHAGIRI': { roadKm: 7.8, baseMinutes: 12 },
      'HOSP-NH48-FORTIS-YESH': { roadKm: 0.8, baseMinutes: 3 },
    },
  },
];
