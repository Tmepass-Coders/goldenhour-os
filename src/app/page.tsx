'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { Activity, ArrowRight, Lock } from 'lucide-react';
import { JudgeDemoBar } from '../components/JudgeDemoBar';

export default function HomeGatewayPage() {
  useEffect(() => {
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      {/* Full-bleed atmospheric hero with Bengaluru highway corridor at dusk */}
      <section className="relative overflow-hidden bg-slate-950 text-white">
        <img
          src="/images/corridor-hero.jpg"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-85"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-slate-950/92 via-slate-950/72 to-slate-950/25"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-slate-950/40"
        />

        {/* Minimal Top Nav */}
        <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 backdrop-blur-md">
              <Activity className="h-4 w-4 text-white" />
            </div>
            <span className="text-sm font-bold tracking-tight text-white">GoldenHour OS</span>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 font-mono text-[10px] font-medium tracking-wide text-slate-200 backdrop-blur-sm sm:inline-block">
              SIMULATED DATA
            </span>
            <Link
              href="/ops/login"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/20"
            >
              <Lock className="h-3.5 w-3.5" />
              Sign in
            </Link>
          </div>
        </header>

        {/* Hero Copy + Primary Actions */}
        <div className="relative z-10 mx-auto max-w-6xl px-5 pb-16 pt-10 sm:px-8 sm:pb-24 sm:pt-16">
          <div className="max-w-xl">
            <p className="font-mono text-[11px] font-medium uppercase tracking-widest text-amber-300/90">
              Bengaluru NH-44 / NH-48 Corridor
            </p>
            <h1 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-5xl sm:leading-[1.1]">
              Right hospital.
              <br />
              First time. Even offline.
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-slate-200 sm:text-base">
              Capability-weighted trauma routing for road crash victims — deterministic triage,
              live ETDC ranking, and 2G SMS fallback.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link
                href="/report"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-red-600 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-red-950/30 transition-colors hover:bg-red-700"
              >
                Report a Crash
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/ops/login"
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/25 bg-white/10 px-6 py-3.5 text-sm font-semibold text-white backdrop-blur-md transition-colors hover:bg-white/20"
              >
                Officials Portal
              </Link>
            </div>

            <p className="mt-4 text-xs text-slate-300/90">
              Public reporting needs no login • Zero personal data • English &amp; ಕನ್ನಡ
            </p>
          </div>
        </div>
      </section>

      {/* Clean Minimal Judge Demo Strip */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-8 sm:px-8 sm:py-10">
        <JudgeDemoBar />
      </main>

      {/* Quiet Single-Line Honesty Disclosure */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-5 py-4 text-[11px] text-slate-500 sm:px-8">
          <p>
            Hospital trauma tiers, ER loads &amp; ICU counts are <strong className="text-slate-700">SIMULATED</strong>.
            ER handovers are <strong className="text-slate-700">PM-RAHAT-style mock packets</strong> (not live e-DAR or 108).
          </p>
          <span className="font-mono text-[10px] text-slate-400">GoldenHour OS • Theme 3 PoC</span>
        </div>
      </footer>
    </div>
  );
}
