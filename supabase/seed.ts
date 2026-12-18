import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import { SEED_HOSPITALS } from '../src/data/seedHospitals';

// Load .env.local first (Next.js convention), then fallback to .env
dotenv.config({ path: '.env.local' });
dotenv.config();

export { SEED_HOSPITALS } from '../src/data/seedHospitals';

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
