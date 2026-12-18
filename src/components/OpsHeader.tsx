'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowRightLeft, LogOut } from 'lucide-react';
import { Brand } from './Brand';
import { logoutOfficial } from '../lib/authClient';
import type { HospitalRow, OfficialProfileRow } from '../types/db';

interface OpsHeaderProps {
  profile: OfficialProfileRow;
  hospital: HospitalRow | null;
}

const roleLabels: Record<OfficialProfileRow['role'], string> = {
  dispatch: 'Dispatch',
  er_desk: 'ER desk',
  hospital_admin: 'Hospital admin',
};

export function OpsHeader({ profile, hospital }: OpsHeaderProps) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  async function handleLogout() {
    setSigningOut(true);
    try {
      await logoutOfficial();
      router.push('/ops/login');
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <header className="gh-ops-top">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3.5 lg:px-6">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
          <Brand />
          <div className="min-w-0 border-l border-stone-700 pl-4 leading-tight">
            <p className="font-semibold">{roleLabels[profile.role]}</p>
            <p className="mt-1 truncate text-xs text-stone-300" title={profile.full_name}>
              {hospital?.name ?? profile.full_name}
            </p>
          </div>
          {profile.is_demo && <span className="rounded-full border border-[#76613d] bg-[#332b1f] px-2.5 py-1 text-xs font-semibold text-[var(--gh-gold)]">Demo session</span>}
        </div>

        <div className="flex items-center gap-2">
          <Link href="/ops/login" className="gh-button gh-button-dark">
            <ArrowRightLeft size={15} aria-hidden="true" /> Switch role
          </Link>
          <button type="button" disabled={signingOut} onClick={handleLogout} className="gh-button gh-button-dark">
            <LogOut size={15} aria-hidden="true" /> {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
        </div>
      </div>
    </header>
  );
}
