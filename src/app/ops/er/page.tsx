'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { getSupabaseBrowserClient } from '../../../lib/supabaseClient';
import {
  authFetch,
  fetchCurrentOfficial,
  getRoleHomePath,
} from '../../../lib/authClient';
import { OpsHeader } from '../../../components/OpsHeader';
import { ErDeskView } from '../../../components/ErDeskView';
import type {
  HandoverRow,
  HospitalRow,
  IncidentRow,
  OfficialProfileRow,
} from '../../../types/db';

export default function OpsErPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<OfficialProfileRow | null>(null);
  const [ownHospital, setOwnHospital] = useState<HospitalRow | null>(null);
  const [roleError, setRoleError] = useState<string | null>(null);

  const [handovers, setHandovers] = useState<HandoverRow[]>([]);
  const [incidents, setIncidents] = useState<IncidentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [globalError, setGlobalError] = useState<string | null>(null);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setGlobalError(null);
    try {
      const me = await fetchCurrentOfficial();
      if (!me) {
        router.replace('/ops/login?next=/ops/er');
        return;
      }
      setProfile(me.profile);
      setOwnHospital(me.hospital);

      if (me.profile.role !== 'er_desk') {
        setRoleError(
          `Your account role is '${me.profile.role}'. Access to Receiving ER Desk is restricted to 'er_desk' officials.`
        );
        setLoading(false);
        return;
      }

      // RLS automatically filters these queries strictly to me.profile.hospital_id
      const supabase = getSupabaseBrowserClient();
      const [handRes, incRes] = await Promise.all([
        supabase.from('handovers').select('*').order('updated_at', { ascending: false }).limit(25),
        supabase.from('incidents').select('*').order('created_at', { ascending: false }).limit(25),
      ]);

      if (handRes.error) throw new Error(handRes.error.message);
      if (incRes.error) throw new Error(incRes.error.message);

      setHandovers((handRes.data ?? []) as HandoverRow[]);
      setIncidents((incRes.data ?? []) as IncidentRow[]);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to load ER Desk.');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  // Authenticated Realtime sync (RLS-scoped to this ER's hospital_id)
  useEffect(() => {
    if (!profile || profile.role !== 'er_desk') return;
    let supabase;
    try {
      supabase = getSupabaseBrowserClient();
    } catch {
      return;
    }

    const channel = supabase
      .channel('ops-er-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'handovers' },
        (payload) => {
          if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
            const row = payload.new as HandoverRow;
            if (row.hospital_id === profile.hospital_id) {
              setHandovers((prev) => [row, ...prev.filter((h) => h.id !== row.id)]);
            }
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'incidents' },
        (payload) => {
          if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
            const row = payload.new as IncidentRow;
            if (row.selected_hospital_id === profile.hospital_id) {
              setIncidents((prev) => [row, ...prev.filter((i) => i.id !== row.id)]);
            }
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile]);

  async function handlePatchHandover(
    handoverId: string,
    payload: {
      acknowledgedByEr?: boolean;
      toggleChecklistItemId?: string;
      markHandedOver?: boolean;
    }
  ) {
    const res = await authFetch(`/api/handovers/${handoverId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to update handover.');
    }
    if (data.handover) {
      setHandovers((prev) =>
        prev.map((h) => (h.id === data.handover.id ? data.handover : h))
      );
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-xs font-medium text-slate-600">
        Verifying ER Desk JWT and loading hospital-scoped handovers...
      </div>
    );
  }

  if (roleError && profile) {
    return (
      <div className="min-h-screen bg-slate-50">
        <OpsHeader profile={profile} hospital={ownHospital} />
        <main className="mx-auto max-w-xl px-4 py-12">
          <div className="rounded-lg border border-red-300 bg-white p-6 text-center">
            <h2 className="text-base font-bold text-red-900">Role Access Restricted</h2>
            <p className="mt-2 text-xs text-slate-700">{roleError}</p>
            <Link
              href={getRoleHomePath(profile.role)}
              className="mt-4 inline-block rounded-md bg-slate-950 px-4 py-2 text-xs font-bold text-white"
            >
              Go to Your Workspace
            </Link>
          </div>
        </main>
      </div>
    );
  }

  if (!profile) return null;

  return (
    <div className="min-h-screen bg-slate-50">
      <OpsHeader profile={profile} hospital={ownHospital} />
      <main className="mx-auto max-w-7xl px-4 py-5">
        {globalError && (
          <div className="mb-4 rounded-md border border-red-700 bg-red-50 px-4 py-3 text-xs font-semibold text-red-900">
            {globalError}
          </div>
        )}

        <div className="mb-4 rounded-md border border-slate-300 bg-white px-4 py-2.5 text-xs text-slate-700">
          <strong>Hospital Isolation Enforced (RLS):</strong> Showing only incoming handovers
          explicitly dispatched to <strong>{ownHospital?.name ?? 'your hospital'}</strong>.
        </div>

        <ErDeskView
          handovers={handovers}
          incidents={incidents}
          hospitals={ownHospital ? [ownHospital] : []}
          onPatchHandover={handlePatchHandover}
        />
      </main>
    </div>
  );
}
