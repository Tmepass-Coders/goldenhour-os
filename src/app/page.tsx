'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { Activity, AlertTriangle, ArrowRight, Lock, ShieldCheck } from 'lucide-react';
import { JudgeDemoBar } from '../components/JudgeDemoBar';
import { SimulatedBadge } from '../components/SimulatedBadge';

const WORKFLOW_STEPS = [
  { num: '01', title: 'Report', detail: 'EN / ಕನ್ನಡ • Zero PII • Offline SMS' },
  { num: '02', title: 'Triage', detail: 'Deterministic L1 / L2 / L3 rules' },
  { num: '03', title: 'Route', detail: 'ETDC capability & freshness rank' },
  { num: '04', title: 'ER Ready', detail: 'Live ETA + PM-RAHAT-style mock packet' },
];

export default function HomeGatewayPage() {
  useEffect(() => {
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Minimal Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-white">
              <Activity className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold tracking-tight text-slate-950">
                  GoldenHour OS
                </span>
                <span className="hidden rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10px] font-medium text-slate-600 sm:inline-block">
                  Bengaluru North/NW Corridor
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Post-Crash Trauma Routing &amp; Pre-Arrival Coordination Prototype
              </p>
            </div>
          </div>
          <SimulatedBadge label="SIMULATED hospital data" />
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
        {/* Hero Value Sentence + Lightweight SVG Route Strip */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="max-w-3xl">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Theme 3 • Software-Only Post-Crash Emergency Care
            </p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
              Route road crash victims to the nearest hospital that can actually treat them — even
              with no network.
            </h1>
          </div>

          {/* Report -> Triage -> Route -> ER Ready strip with lightweight animated SVG route line */}
          <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50/80 p-4">
            <div className="mb-3 hidden sm:block" aria-hidden="true">
              <svg
                viewBox="0 0 800 32"
                className="h-7 w-full"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                {/* Static subtle base track (always visible; static fallback for reduced motion) */}
                <path d="M 48 16 H 752" stroke="#cbd5e1" strokeWidth="2.5" strokeLinecap="round" />
                {/* Animated active clinical flow line (disabled automatically under prefers-reduced-motion) */}
                <path
                  d="M 48 16 H 752"
                  stroke="#047857"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  className="gh-route-animate"
                />
                <circle cx="48" cy="16" r="6" fill="#b91c1c" />
                <circle cx="282" cy="16" r="6" fill="#b45309" />
                <circle cx="518" cy="16" r="6" fill="#0f172a" />
                <circle cx="752" cy="16" r="6" fill="#047857" />
              </svg>
            </div>

            <ol className="grid gap-3 sm:grid-cols-4">
              {WORKFLOW_STEPS.map((step) => (
                <li
                  key={step.num}
                  className="rounded-md border border-slate-200 bg-white px-3 py-2.5"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] font-bold text-slate-400">
                      {step.num}
                    </span>
                    <span className="text-xs font-bold text-slate-950">{step.title}</span>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-slate-600">{step.detail}</p>
                </li>
              ))}
            </ol>
          </div>

          {/* Two Primary Doors */}
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {/* Door 1: Public Bystander Reporter */}
            <div className="flex flex-col justify-between rounded-xl border-2 border-red-700/90 bg-white p-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-red-800">
                    <AlertTriangle className="h-3 w-3" /> Public Reporter • No Login
                  </span>
                  <span className="font-mono text-[10px] font-medium text-slate-500">
                    EN / ಕನ್ನಡ
                  </span>
                </div>
                <h2 className="mt-3 text-lg font-bold text-slate-950">Report a Road Crash</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  Five plain-language taps with large mobile buttons. Collects{' '}
                  <strong className="text-slate-900">zero personal identity</strong> (no name,
                  phone, or photo), works offline, and generates a single-SMS 2G backup code.
                </p>
              </div>

              <Link
                href="/report"
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-red-700 px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-red-800"
              >
                Report a Crash Now
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            {/* Door 2: Officials Sign-In */}
            <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/60 p-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-slate-700">
                    <Lock className="h-3 w-3" /> Officials Portal • Role Login
                  </span>
                  <span className="font-mono text-[10px] font-medium text-slate-500">
                    RLS Isolated
                  </span>
                </div>
                <h2 className="mt-3 text-lg font-bold text-slate-950">
                  108 Dispatch, ER Desk &amp; Hospital Admin
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  Role-scoped workspaces for corridor dispatchers, receiving trauma ER desks, and
                  hospital shift leads updating live readiness and asset availability.
                </p>
              </div>

              <Link
                href="/ops/login"
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg border border-slate-900 bg-slate-900 px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-slate-800"
              >
                Officials Sign-In
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>

        {/* Evaluator / Judge Demo Access */}
        <JudgeDemoBar />

        {/* Quiet, Honest Prototype Disclosure */}
        <footer className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3.5 text-xs text-slate-600">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
          <p className="leading-relaxed">
            <strong className="text-slate-800">Prototype transparency:</strong> Hospital names and
            corridor locations are real Bengaluru facilities, but all trauma tiers, PM-RAHAT
            statuses, ER loads, ICU counts, and asset toggles are{' '}
            <strong className="text-slate-800">SIMULATED</strong> (not real accreditation or live
            occupancy). ER handovers are{' '}
            <strong className="text-slate-800">PM-RAHAT-style mock packets</strong>, not connected
            to live e-DAR, NHA, or 108 CAD systems.
          </p>
        </footer>
      </main>
    </div>
  );
}
