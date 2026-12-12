import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config({ path: '.env.local' });
dotenv.config();

type OfficialRole = 'dispatch' | 'er_desk' | 'hospital_admin';

interface DemoAccountSpec {
  role: OfficialRole;
  fullName: string;
  emailEnv: string;
  passwordEnv: string;
  hospitalCode: string | null;
}

const DEMO_SPECS: DemoAccountSpec[] = [
  {
    role: 'dispatch',
    fullName: 'Judge Demo — 108 Dispatch Console',
    emailEnv: 'DEMO_DISPATCH_EMAIL',
    passwordEnv: 'DEMO_DISPATCH_PASSWORD',
    hospitalCode: null,
  },
  {
    role: 'er_desk',
    fullName: 'Judge Demo — Sparsh Yelahanka ER Desk',
    emailEnv: 'DEMO_ER_EMAIL',
    passwordEnv: 'DEMO_ER_PASSWORD',
    hospitalCode: 'HOSP-NH44-SPARSH-YEL',
  },
  {
    role: 'hospital_admin',
    fullName: 'Judge Demo — Sparsh Yelahanka Hospital Admin',
    emailEnv: 'DEMO_HOSPITAL_ADMIN_EMAIL',
    passwordEnv: 'DEMO_HOSPITAL_ADMIN_PASSWORD',
    hospitalCode: 'HOSP-NH44-SPARSH-YEL',
  },
];

async function run() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local.');
  }

  // Validate all 6 server-only demo env vars exist before mutating anything
  const missing: string[] = [];
  for (const spec of DEMO_SPECS) {
    if (!process.env[spec.emailEnv]) missing.push(spec.emailEnv);
    if (!process.env[spec.passwordEnv]) missing.push(spec.passwordEnv);
  }
  if (missing.length > 0) {
    throw new Error(
      `Missing required demo user env vars in .env.local: ${missing.join(', ')}. ` +
        `Demo credentials must live strictly in server-side env vars.`
    );
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Load hospitals to resolve hospital_id for ER Desk & Hospital Admin
  const { data: hospitals, error: hospErr } = await supabase
    .from('hospitals')
    .select('id, code, name');

  if (hospErr || !hospitals || hospitals.length === 0) {
    throw new Error(
      `Cannot seed demo users before hospitals exist. Run 'npm run seed' first. (${hospErr?.message ?? '0 rows'})`
    );
  }

  const hospitalByCode = new Map(hospitals.map((h) => [h.code, h]));

  // List existing auth users to make seeding idempotent
  const { data: existingList, error: listErr } = await supabase.auth.admin.listUsers({
    page: 1,
    perPage: 200,
  });
  if (listErr) {
    throw new Error(`Failed listing Supabase auth users: ${listErr.message}`);
  }
  const existingByEmail = new Map(
    (existingList?.users ?? []).map((u) => [(u.email ?? '').toLowerCase(), u])
  );

  const summary: Array<{ role: string; email: string; hospital: string; status: string }> = [];

  for (const spec of DEMO_SPECS) {
    const email = process.env[spec.emailEnv]!.trim();
    const password = process.env[spec.passwordEnv]!;

    if (password.length < 8) {
      throw new Error(`Password in ${spec.passwordEnv} must be at least 8 characters.`);
    }

    let hospitalId: string | null = null;
    let hospitalLabel = 'ALL CORRIDOR (108)';

    if (spec.hospitalCode) {
      const hosp = hospitalByCode.get(spec.hospitalCode);
      if (!hosp) {
        throw new Error(`Required demo hospital ${spec.hospitalCode} not found in hospitals table.`);
      }
      hospitalId = hosp.id;
      hospitalLabel = hosp.name;
    }

    const existingUser = existingByEmail.get(email.toLowerCase());
    let userId: string;
    let status: string;

    if (existingUser) {
      const { error: updErr } = await supabase.auth.admin.updateUserById(existingUser.id, {
        password,
        email_confirm: true,
        user_metadata: { role: spec.role, is_demo: true },
      });
      if (updErr) {
        throw new Error(`Failed updating auth user ${email}: ${updErr.message}`);
      }
      userId = existingUser.id;
      status = 'updated';
    } else {
      const { data: created, error: createErr } = await supabase.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { role: spec.role, is_demo: true },
      });
      if (createErr || !created.user) {
        throw new Error(`Failed creating auth user ${email}: ${createErr?.message ?? 'unknown'}`);
      }
      userId = created.user.id;
      status = 'created';
    }

    const { error: profErr } = await supabase.from('official_profiles').upsert(
      {
        user_id: userId,
        email,
        full_name: spec.fullName,
        role: spec.role,
        hospital_id: hospitalId,
        is_demo: true,
      },
      { onConflict: 'user_id' }
    );

    if (profErr) {
      throw new Error(`Failed upserting official_profiles for ${email}: ${profErr.message}`);
    }

    summary.push({ role: spec.role, email, hospital: hospitalLabel, status });
  }

  console.log('\nSeeded 3 role-scoped Supabase Auth demo accounts:');
  console.table(summary);
}

run().catch((err) => {
  console.error('Demo user seed failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
