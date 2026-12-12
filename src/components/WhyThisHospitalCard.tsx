'use client';

import { HelpCircle } from 'lucide-react';
import { SimulatedBadge } from './SimulatedBadge';
import type { HospitalRouteEvaluation, RoutingDecision } from '../types';

interface WhyThisHospitalCardProps {
  decision: RoutingDecision;
}

interface BarSegment {
  label: string;
  value: number;
  colorClass: string;
}

function BreakdownRow({
  title,
  evalItem,
  maxEtdc,
  accentClass,
}: {
  title: string;
  evalItem: HospitalRouteEvaluation;
  maxEtdc: number;
  accentClass: string;
}) {
  const segments: BarSegment[] = [
    { label: 'Road Travel ETA', value: evalItem.travelEtaMin, colorClass: 'bg-slate-800' },
    { label: 'SIM ER Congestion', value: evalItem.congestionPenaltyMin, colorClass: 'bg-amber-600' },
    { label: 'SIM Capability Mismatch', value: evalItem.capabilityPenaltyMin, colorClass: 'bg-red-700' },
    { label: 'SIM 0 ICU Beds', value: evalItem.zeroIcuPenaltyMin, colorClass: 'bg-rose-900' },
    { label: 'Data Staleness', value: evalItem.stalenessPenaltyMin, colorClass: 'bg-violet-700' },
    { label: 'SIM PM-RAHAT Tie', value: evalItem.pmRahatPenaltyMin, colorClass: 'bg-sky-700' },
  ].filter((s) => s.value > 0);

  const scaleDenom = Math.max(maxEtdc, 1);

  return (
    <div className="space-y-1.5 rounded-md border border-slate-200 bg-slate-50/70 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={`font-bold uppercase tracking-wide ${accentClass}`}>{title}:</span>
          <span className="font-bold text-slate-950">{evalItem.hospital.name}</span>
          {evalItem.capabilityDowngraded && (
            <span className="rounded bg-red-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-red-900">
              EFF L{evalItem.effectiveTraumaLevel} (Missing {evalItem.missingCriticalAssets.join(', ')})
            </span>
          )}
          {evalItem.freshnessStatus !== 'FRESH' && (
            <span className="rounded bg-violet-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-violet-950">
              {evalItem.freshnessStatus === 'CRITICAL_STALE' ? 'CALL ER (>4h STALE)' : 'STALE (>2h)'}
            </span>
          )}
        </div>
        <span className="font-mono text-xs font-extrabold text-slate-950">
          Total ETDC: {evalItem.etdcMin.toFixed(1)} min
        </span>
      </div>

      {/* Stacked Proportional Bar */}
      <div className="flex h-4 w-full overflow-hidden rounded bg-slate-200">
        {segments.map((seg) => (
          <div
            key={seg.label}
            style={{ width: `${Math.max(2, (seg.value / scaleDenom) * 100)}%` }}
            title={`${seg.label}: ${seg.value.toFixed(1)} min`}
            className={`${seg.colorClass} h-full border-r border-white/40 last:border-r-0`}
          />
        ))}
      </div>

      {/* Exact Itemized Numbers */}
      <div className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-[11px] text-slate-700">
        {segments.map((seg) => (
          <span key={seg.label} className="inline-flex items-center gap-1">
            <span className={`inline-block h-2 w-2 rounded-sm ${seg.colorClass}`} />
            {seg.label}: <strong>{seg.value.toFixed(1)}m</strong>
          </span>
        ))}
      </div>
    </div>
  );
}

export function WhyThisHospitalCard({ decision }: WhyThisHospitalCardProps) {
  const maxEtdc = Math.max(
    decision.nearestHospital.etdcMin,
    decision.recommendedHospital.etdcMin,
    10
  );

  return (
    <section className="rounded-lg border border-slate-300 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
        <div className="flex items-center gap-2">
          <HelpCircle className="h-4 w-4 text-slate-900" />
          <h3 className="text-sm font-bold text-slate-950">
            Why This Hospital? — Deterministic ETDC Breakdown
          </h3>
        </div>
        <SimulatedBadge label="ASSUMED WEIGHTS • SIMULATED STATUSES" />
      </div>

      <p className="mt-2.5 rounded-md border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-slate-900">
        {decision.recommendationSummary}
      </p>

      <div className="mt-3 space-y-2.5">
        <BreakdownRow
          title="Nearest Baseline"
          evalItem={decision.nearestHospital}
          maxEtdc={maxEtdc}
          accentClass="text-red-800"
        />
        <BreakdownRow
          title="Recommended #1"
          evalItem={decision.recommendedHospital}
          maxEtdc={maxEtdc}
          accentClass="text-emerald-800"
        />
      </div>

      <p className="mt-2.5 text-[11px] text-slate-500">
        Every penalty term above is an explicit prototype engineering assumption (not clinically
        validated) applied to SIMULATED hospital states. Dispatchers retain final human override
        authority with reason logging.
      </p>
    </section>
  );
}
