'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { Activity, ArrowRight, Lock, ShieldAlert } from 'lucide-react';
import { JudgeDemoBar } from '../components/JudgeDemoBar';

const PIPELINE_STEPS = [
  { num: '01', title: 'Report', detail: 'Zero-PII taps or 2G SMS' },
  { num: '02', title: 'Triage', detail: 'Deterministic L1 / L2 / L3' },
  { num: '03', title: 'Route', detail: 'Capability & ER-load ETDC' },
  { num: '04', title: 'ER Ready', detail: 'Live ETA + mock packet' },
];

export default function HomeGatewayPage() {
  useEffect(() => {
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] text-[#0F172A]">
      {/* Compact Swiss Clinical Top Bar */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-slate-900 text-white">
              <Activity className="h-4 w-4" />
            </div>
            <div className="leading-tight">
              <span className="block text-sm font-bold tracking-tight text-slate-950">
                GoldenHour OS
              </span>
              <span className="block text-xs text-slate-500">
                Bengaluru North/NW Corridor · NH-44 / NH-48
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-xs text-slate-600 sm:inline-block">
              SIMULATED hospital data
            </span>
            <Link
              href="/ops/login"
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-slate-900 hover:bg-slate-50"
            >
              <Lock className="h-3.5 w-3.5" />
              Officials Sign In
            </Link>
          </div>
        </div>
      </header>

      {/* Main Above-the-Fold Operational Workspace */}
      <main className="mx-auto w-full max-w-5xl flex-1 space-y-5 px-4 py-6 sm:px-6 sm:py-8">
        {/* Hero Card */}
        <section className="rounded-lg border border-slate-200 bg-white p-5 sm:p-7">
          <div className="max-w-3xl">
            <p className="font-mono text-xs font-semibold uppercase tracking-wide text-slate-500">
              Emergency Trauma Routing &amp; Pre-Arrival Coordination
            </p>
            <h1 className="mt-2 text-2xl font-bold leading-snug tracking-tight text-slate-950">
              Route road crash victims to the nearest hospital that can actually treat them — even
              with no network.
            </h1>
          </div>

          {/* 4-Step Horizontal Pipeline with Hairline SVG Connector */}
          <div className="relative mt-6">
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute left-0 right-0 top-3.5 hidden h-2 w-full sm:block"
              preserveAspectRatio="none"
              viewBox="0 0 1000 8"
            >
              <line
                x1="40"
                y1="4"
                x2="960"
                y2="4"
                stroke="#CBD5E1"
                strokeWidth="1.5"
              />
              <line
                x1="40"
                y1="4"
                x2="960"
                y2="4"
                stroke="#047857"
                strokeWidth="1.5"
                className="gh-route-animate"
              />
            </svg>

            <ol className="relative grid grid-cols-2 gap-3 sm:grid-cols-4">
              {PIPELINE_STEPS.map((st) => (
                <li
                  key={st.num}
                  className="rounded-md border border-slate-200 bg-[#F8FAFC] px-3 py-2.5"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold tabular-nums text-emerald-700">
                      {st.num}
                    </span>
                    <span className="text-sm font-semibold text-slate-950">{st.title}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">{st.detail}</p>
                </li>
              ))}
            </ol>
          </div>

          {/* Two Balanced Action Doors */}
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <Link
              href="/report"
              className="group flex flex-col justify-between rounded-lg border border-red-200 bg-white p-4 transition-colors hover:border-red-700 hover:bg-red-50/30"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase text-red-700">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Public · No Login
                  </span>
                  <span className="font-mono text-xs text-slate-500">EN · ಕನ್ನಡ · हिन्दी</span>
                </div>
                <h2 className="mt-2 text-base font-bold text-slate-950">Report a Road Crash</h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  5-tap plain-language crash alert with zero personal data, offline queue, and
                  single-segment 2G SMS backup.
                </p>
              </div>
              <div className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-red-700">
                Open Bystander Reporter
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </div>
            </Link>

            <Link
              href="/ops/login"
              className="group flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-4 transition-colors hover:border-slate-900 hover:bg-slate-50"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase text-slate-700">
                    <Lock className="h-3.5 w-3.5" />
                    Officials · Role-Scoped RLS
                  </span>
                  <span className="font-mono text-xs text-slate-500">108 · ER · Admin</span>
                </div>
                <h2 className="mt-2 text-base font-bold text-slate-950">Officials Portal</h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Authenticated workspaces for 108 corridor dispatch, hospital-scoped ER handovers,
                  and self-updated trauma capacity.
                </p>
              </div>
              <div className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                Sign In to Operations
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </div>
            </Link>
          </div>
        </section>

        {/* Compact Judge Demo Access Strip */}
        <JudgeDemoBar />
      </main>

      {/* Quiet 2-Line Clinical Disclosure Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-5xl px-4 py-3.5 text-xs leading-relaxed text-slate-500 sm:px-6">
          <p>
            <strong className="font-semibold text-slate-700">Prototype Disclosure:</strong> Hospital
            trauma levels, PM-RAHAT designations, ER loads, ICU counts, and asset toggles are{' '}
            <strong className="font-semibold text-slate-700">SIMULATED</strong> engineering
            assumptions and do not represent live hospital occupancy or official accreditation.
          </p>
          <p className="mt-0.5">
            ER pre-arrival transfers use a{' '}
            <strong className="font-semibold text-slate-700">PM-RAHAT-style mock packet</strong>{' '}
            (not connected to official MoRTH e-DAR, NHA, or 108 CAD). In a real emergency, dial 108.
          </p>
        </div>
      </footer>
    </div>
  );
}
