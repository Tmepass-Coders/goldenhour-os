import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import type { HospitalRecord } from '../src/types';

// Load .env.local first (Next.js convention), then fallback to .env
dotenv.config({ path: '.env.local' });
dotenv.config();

/**
 * 12 real hospitals along the Bengaluru North / Northwest corridor
 * (Avalahalli / Yelahanka / NH-44 Bellary Rd / Hebbal / Yeshwanthpur / NH-48 Tumakuru Rd).
 *
 * TRANSPARENCY FLAGS:
 * 1. `coord_verified: false` — approximate corridor coordinates; verify rooftop pins on Google Maps before submission.
 * 2. `is_simulated_status: true` — trauma level, PM-RAHAT status, ER load %, ICU beds, and capabilities
 *    are SIMULATED for prototype demonstration and must be labeled SIMULATED in UI.
 * 3. Avalahalli center reference (13.1365, 77.5646):
 *    Source: Housing.com — https://housing.com/pin-code/avalahalli-bangalore-pin-code-560049
 */
export const SEED_HOSPITALS: HospitalRecord[] = [
  // --- Yelahanka / Avalahalli Local Cluster ---
  {
    code: 'HOSP-YEL-NAVACHETHANA',
    name: 'Navachethana Hospital',
    corridor: 'YELAHANKA-LOCAL',
    address: '17/A2, 3rd B Cross Rd, RWF West Colony, Yelahanka New Town, Bengaluru 560064',
    lat: 13.1035,
    lng: 77.575,
    coord_verified: false,
    is_simulated_status: true,
    sim_trauma_level: 3,
    sim_pm_rahat_status: 'LITE',
    sim_er_load_pct: 45,
    sim_icu_beds_available: 1,
    sim_capabilities: { ct_scan: false, neurosurgery: false, blood_bank: false, ot_24x7: true },
  },
  {
    code: 'HOSP-YEL-ESHA',
    name: 'Esha Multi Speciality Hospital',
    corridor: 'YELAHANKA-LOCAL',
    address: 'Major Sandeep Unnikrishnan Rd, Attur Layout, Yelahanka New Town, Bengaluru 560064',
    lat: 13.0992,
    lng: 77.5698,
    coord_verified: false,
    is_simulated_status: true,
    sim_trauma_level: 3,
    sim_pm_rahat_status: 'NON_DESIGNATED',
    sim_er_load_pct: 40,
    sim_icu_beds_available: 1,
    sim_capabilities: { ct_scan: false, neurosurgery: false, blood_bank: false, ot_24x7: true },
  },
  {
    code: 'HOSP-YEL-GOVT',
    name: 'General Hospital Yelahanka',
    corridor: 'YELAHANKA-LOCAL',
    address: 'Railway Station Rd, Gandhi Nagar, Yelahanka, Bengaluru 560064',
    lat: 13.0995,
    lng: 77.5963,
    coord_verified: false,
    is_simulated_status: true,
    sim_trauma_level: 3,
    sim_pm_rahat_status: 'LITE',
    sim_er_load_pct: 75,
    sim_icu_beds_available: 0,
    sim_capabilities: { ct_scan: false, neurosurgery: false, blood_bank: false, ot_24x7: false },
  },

  // --- NH-44 (Bellary Rd / Airport Corridor) ---
  {
    code: 'HOSP-NH44-MANIPAL-YEL',
    name: 'Manipal Hospital Yelahanka',
    corridor: 'NH-44',
    address: 'Sy No. 23/3, Venkatala Village, Bellary Rd (NH-44), Yelahanka, Bengaluru 560064',
    lat: 13.1128,
    lng: 77.6005,
    coord_verified: false,
    is_simulated_status: true,
    sim_trauma_level: 2,
    sim_pm_rahat_status: 'DESIGNATED',
    sim_er_load_pct: 55,
    sim_icu_beds_available: 4,
    sim_capabilities: { ct_scan: true, neurosurgery: false, blood_bank: true, ot_24x7: true },
  },
  {
    code: 'HOSP-NH44-SPARSH-YEL',
    name: 'Sparsh Hospital Yelahanka',
    corridor: 'NH-44',
    address: 'New Airport Rd, Kogilu Cross, Nehru Nagar, Bengaluru 560064',
    lat: 13.1066,
    lng: 77.6074,
    coord_verified: false,
    is_simulated_status: true,
    sim_trauma_level: 1,
    sim_pm_rahat_status: 'DESIGNATED',
    sim_er_load_pct: 52,
    sim_icu_beds_available: 6,
    sim_capabilities: { ct_scan: true, neurosurgery: true, blood_bank: true, ot_24x7: true },
  },
  {
    code: 'HOSP-NH44-ASTER-CMI',
    name: 'Aster CMI Hospital',
    corridor: 'NH-44',
    address: 'NH-44, New Airport Rd, Sahakar Nagar, Hebbal, Bengaluru 560092',
    lat: 13.0543,
    lng: 77.5913,
    coord_verified: false,
    is_simulated_status: true,
    sim_trauma_level: 1,
    sim_pm_rahat_status: 'DESIGNATED',
    sim_er_load_pct: 62,
    sim_icu_beds_available: 8,
    sim_capabilities: { ct_scan: true, neurosurgery: true, blood_bank: true, ot_24x7: true },
  },
  {
    code: 'HOSP-NH44-MANIPAL-HEB',
    name: 'Manipal Hospital Hebbal',
    corridor: 'NH-44',
    address: 'Kirloskar Business Park, Bellary Rd, Hebbal Kempapura, Bengaluru 560024',
    lat: 13.0498,
    lng: 77.5931,
    coord_verified: false,
    is_simulated_status: true,
    sim_trauma_level: 1,
    sim_pm_rahat_status: 'DESIGNATED',
    sim_er_load_pct: 70,
    sim_icu_beds_available: 5,
    sim_capabilities: { ct_scan: true, neurosurgery: true, blood_bank: true, ot_24x7: true },
  },
  {
    code: 'HOSP-NH44-BAPTIST',
    name: 'Bangalore Baptist Hospital',
    corridor: 'NH-44',
    address: 'Bellary Rd, Vinayakanagar, Hebbal, Bengaluru 560024',
    lat: 13.0359,
    lng: 77.5894,
    coord_verified: false,
    is_simulated_status: true,
    sim_trauma_level: 2,
    sim_pm_rahat_status: 'DESIGNATED',
    sim_er_load_pct: 64,
    sim_icu_beds_available: 3,
    sim_capabilities: { ct_scan: true, neurosurgery: false, blood_bank: true, ot_24x7: true },
  },
  {
    code: 'HOSP-NH44-AKASH-DEV',
    name: 'Akash Super Speciality Hospital',
    corridor: 'NH-44',
    address: 'Prasannahalli Main Rd, near KIA, Devanahalli, Karnataka 562110',
    lat: 13.2412,
    lng: 77.7021,
    coord_verified: false,
    is_simulated_status: true,
    sim_trauma_level: 2,
    sim_pm_rahat_status: 'DESIGNATED',
    sim_er_load_pct: 38,
    sim_icu_beds_available: 5,
    sim_capabilities: { ct_scan: true, neurosurgery: false, blood_bank: true, ot_24x7: true },
  },

  // --- Link Road & NH-48 (Tumakuru Rd / Yeshwanthpur Corridor) ---
  {
    code: 'HOSP-LINK-RAMAIAH',
    name: 'Ramaiah Memorial Hospital',
    corridor: 'LINK-ROAD',
    address: 'New BEL Rd, M S Ramaiah Nagar, Mathikere, Bengaluru 560054',
    lat: 13.0289,
    lng: 77.5685,
    coord_verified: false,
    is_simulated_status: true,
    sim_trauma_level: 1,
    sim_pm_rahat_status: 'DESIGNATED',
    sim_er_load_pct: 58,
    sim_icu_beds_available: 7,
    sim_capabilities: { ct_scan: true, neurosurgery: true, blood_bank: true, ot_24x7: true },
  },
  {
    code: 'HOSP-NH48-SAPTHAGIRI',
    name: 'Sapthagiri Hospital',
    corridor: 'NH-48',
    address: '15, Hesarghatta Rd, Chikkasandra, Chikkabanavara, Bengaluru 560090',
    lat: 13.0695,
    lng: 77.5037,
    coord_verified: false,
    is_simulated_status: true,
    sim_trauma_level: 2,
    sim_pm_rahat_status: 'DESIGNATED',
    sim_er_load_pct: 48,
    sim_icu_beds_available: 4,
    sim_capabilities: { ct_scan: true, neurosurgery: false, blood_bank: true, ot_24x7: true },
  },
  {
    code: 'HOSP-NH48-FORTIS-YESH',
    name: 'Fortis Hospital Yeshwanthpur',
    corridor: 'NH-48',
    address: '2, Tumkur Rd (NH-48), next to Goraguntepalya Metro, Yeshwanthpur, Bengaluru 560022',
    lat: 13.0284,
    lng: 77.5408,
    coord_verified: false,
    is_simulated_status: true,
    sim_trauma_level: 1,
    sim_pm_rahat_status: 'DESIGNATED',
    sim_er_load_pct: 50,
    sim_icu_beds_available: 6,
    sim_capabilities: { ct_scan: true, neurosurgery: true, blood_bank: true, ot_24x7: true },
  },
];

export async function runSeed() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local or .env.');
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey);
  console.log(`Seeding ${SEED_HOSPITALS.length} real Bengaluru hospitals (SIMULATED statuses)...`);

  const { data, error } = await supabase
    .from('hospitals')
    .upsert(SEED_HOSPITALS, { onConflict: 'code' })
    .select('code, name, coord_verified, sim_trauma_level, sim_pm_rahat_status');

  if (error) {
    throw new Error(`Supabase seed failed: ${error.message}`);
  }

  console.table(data);
}

const isDirectRun =
  typeof process !== 'undefined' && process.argv[1]?.replace(/\\/g, '/').endsWith('supabase/seed.ts');

if (isDirectRun) {
  runSeed().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
