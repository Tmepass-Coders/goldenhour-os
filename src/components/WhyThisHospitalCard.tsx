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
  titleClass,
}: {
  title: string;
  evalItem: HospitalRouteEvaluation;
  maxEtdc: number;
  titleClass: string;
}) {
  const segments: BarSegment[] = [
    { label: 'Travel ETA', value: evalItem.travelEtaMin, colorClass: 'bg-slate-800' },
    { label: 'SIM ER Load', value: evalItem.congestionPenaltyMin, colorClass: 'bg-amber-600' },
    { label: 'SIM Capability Gap', value: evalItem.capabilityPenaltyMin, colorClass: 'bg-red-700' },
    { label: 'SIM 0 ICU', value: evalItem.zeroIcuPenaltyMin, colorClass: 'bg-red-950' },
    { label: 'Staleness', value: evalItem.stalenessPenaltyMin, colorClass: 'bg-amber-800' },
    { label: 'SIM PM-RAHAT', value: evalItem.pmRahatPenaltyMin, colorClass: 'bg-slate-400' },
  ].filter((s) => s.value > 0);

  const scaleDenom = Math.max(maxEtdc, 1);

  return (
    <div className="space-y-1.5 rounded-md border border-slate-200 bg-[#F8FAFC] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={`font-mono font-semibold uppercase tracking-wide ${titleClass}`}>
            {title}
          </span>
          <span className="text-sm font-semibold text-slate-950">{evalItem.hospital.name}</span>
          {evalItem.capabilityDowngraded && (
            <span className="rounded-md border border-red-200 bg-red-50 px-1.5 py-0.5 font-mono text-xs font-semibold text-red-900">
              EFF L{evalItem.effectiveTraumaLevel} (no {evalItem.missingCriticalAssets.join(', ')})
            </span>
          )}
          {evalItem.freshnessStatus !== 'FRESH' && (
            <span className="rounded-md border border-amber-300 bg-amber-50 px-1.5 py-0.5 font-mono text-xs font-semibold text-amber-900">
              {evalItem.freshnessStatus === 'CRITICAL_STALE' ? 'Call ER (>4h stale)' : 'Stale (>2h)'}
            </span>
          )}
        </div>
        <span className="font-mono text-sm font-bold tabular-nums text-slate-950">
          {evalItem.etdcMin.toFixed(1)}m ETDC
        </span>
      </div>

      {/* Proportional Stacked Bar */}
      <div className="flex h-3 w-full overflow-hidden rounded-sm bg-slate-200">
        {segments.map((seg) => (
          <div
            key={seg.label}
            style={{ width: `${Math.max(2, (seg.value / scaleDenom) * 100)}%` }}
            title={`${seg.label}: ${seg.value.toFixed(1)} min`}
            className={`${seg.colorClass} h-full border-r border-white/60 last:border-r-0`}
          />
        ))}
      </div>

      <div className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-xs tabular-nums text-slate-600">
        {segments.map((seg) => (
          <span key={seg.label} className="inline-flex items-center gap-1">
            <span className={`inline-block h-2 w-2 rounded-sm ${seg.colorClass}`} />
            {seg.label}: <strong className="text-slate-900">{seg.value.toFixed(1)}m</strong>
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
    <section className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
        <div className="flex items-center gap-2">
          <HelpCircle className="h-4 w-4 text-slate-700" />
          <h3 className="text-sm font-semibold text-slate-950">
            Why This Hospital? — ETDC Breakdown
          </h3>
        </div>
        <SimulatedBadge label="Assumed weights · SIMULATED data" />
      </div>

      <p className="rounded-md border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-xs font-medium leading-relaxed text-slate-900 sm:text-sm">
        {decision.recommendationSummary}
      </p>

      <div className="mt-3 grid gap-2.5 lg:grid-cols-2">
        <BreakdownRow
          title="Nearest"
          evalItem={decision.nearestHospital}
          maxEtdc={maxEtdc}
          titleClass="text-red-700"
        />
        <BreakdownRow
          title="Recommended"
          evalItem={decision.recommendedHospital}
          maxEtdc={maxEtdc}
          titleClass="text-emerald-700"
        />
      </div>
    </section>
  );
}
