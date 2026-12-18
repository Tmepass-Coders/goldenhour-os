'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowUpRight, Building2, Loader2, Radio, Stethoscope } from 'lucide-react';
import { getRoleHomePath, loginWithDemoRole } from '../lib/authClient';
import type { OfficialRole } from '../types';

const workspaces = [
  { role: 'dispatch', name: '108 Dispatch', description: 'Triage and route incidents across the corridor.', icon: Radio },
  { role: 'er_desk', name: 'Sparsh ER Desk', description: 'Track arrivals and prepare for incoming patients.', icon: Stethoscope },
  { role: 'hospital_admin', name: 'Sparsh Hospital Admin', description: 'Update simulated ICU beds and trauma resources.', icon: Building2 },
] as const;

export function JudgeDemoBar({ dark = false }: { dark?: boolean }) {
  const router = useRouter();
  const [loadingRole, setLoadingRole] = useState<OfficialRole | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleDemoClick(role: OfficialRole) {
    setError(null);
    setLoadingRole(role);
    try {
      const profile = await loginWithDemoRole(role);
      router.push(getRoleHomePath(profile.role));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login failed.');
    } finally {
      setLoadingRole(null);
    }
  }

  return (
    <section aria-labelledby="demo-workspaces" className={dark ? 'gh-demo gh-demo-dark' : 'gh-demo'}>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id="demo-workspaces">Demo workspaces</h2>
        <p>Choose a role to explore the simulated corridor.</p>
      </div>
      {error && <p role="alert" className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">{error}</p>}
      <div className="grid gap-3 sm:grid-cols-3">
        {workspaces.map(({ role, name, description, icon: Icon }) => (
          <button
            key={role}
            type="button"
            disabled={loadingRole !== null}
            aria-busy={loadingRole === role}
            onClick={() => handleDemoClick(role)}
            className="gh-demo-card"
          >
            <span className="gh-demo-icon"><Icon size={19} aria-hidden="true" /></span>
            <span>
              <strong>{loadingRole === role ? 'Opening workspace…' : name}</strong>
              <small>{description}</small>
            </span>
            {loadingRole === role
              ? <Loader2 size={16} className="motion-safe:animate-spin" aria-hidden="true" />
              : <ArrowUpRight size={16} aria-hidden="true" />}
          </button>
        ))}
      </div>
    </section>
  );
}
