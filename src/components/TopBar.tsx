'use client';

import { useState } from 'react';
import { Activity, AlertTriangle, ChevronDown, Wifi, WifiOff } from 'lucide-react';
import { CRASH_PRESETS } from '../config/presets';
import type { CrashPreset } from '../types';

export type ActiveRole = 'EMT' | 'DISPATCH' | 'ER';

interface TopBarProps {
  activeRole: ActiveRole;
  onRoleChange: (role: ActiveRole) => void;
  onRunPreset: (preset: CrashPreset) => Promise<void>;
  presetLoadingId: string | null;
  isOfflineEffective: boolean;
  simulatedOffline: boolean;
  onToggleSimulatedOffline: () => void;
  pendingQueueCount: number;
}

const ROLES: Array<{ id: ActiveRole; label: string }> = [
  { id: 'EMT', label: '1. EMT Triage' },
  { id: 'DISPATCH', label: '2. 108 Dispatch' },
  { id: 'ER', label: '3. ER Desk' },
];

export function TopBar({
  activeRole,
  onRoleChange,
  onRunPreset,
  presetLoadingId,
  isOfflineEffective,
  simulatedOffline,
  onToggleSimulatedOffline,
  pendingQueueCount,
}: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 md:flex-row md:items-center md:justify-between">
        {/* Brand & Network Status */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-md border border-slate-900 bg-slate-900 text-white">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-slate-950">
                  GoldenHour OS
                </h1>
                <span className="rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                  BENGALURU CORRIDOR PoC
                </span>
              </div>
              <p className="text-xs text-slate-600">
                Capability-Weighted Trauma Routing &amp; Pre-Arrival Mock Handover
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleSimulatedOffline}
            title="Toggle simulated rural dead-zone offline mode"
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold md:hidden ${
              isOfflineEffective
                ? 'border-red-700 bg-red-50 text-red-900'
                : 'border-emerald-700 bg-emerald-50 text-emerald-900'
            }`}
          >
            {isOfflineEffective ? <WifiOff className="h-3.5 w-3.5" /> : <Wifi className="h-3.5 w-3.5" />}
            {isOfflineEffective ? 'OFFLINE' : 'ONLINE'}
          </button>
        </div>

        {/* Role Switcher */}
        <nav
          aria-label="Role Switcher"
          className="grid grid-cols-3 rounded-lg border border-slate-300 bg-slate-100 p-1"
        >
          {ROLES.map((role) => {
            const active = activeRole === role.id;
            return (
              <button
                key={role.id}
                type="button"
                onClick={() => onRoleChange(role.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
                  active
                    ? 'bg-slate-950 text-white shadow-sm'
                    : 'text-slate-700 hover:bg-white hover:text-slate-950'
                }`}
              >
                {role.label}
              </button>
            );
          })}
        </nav>

        {/* Actions: Offline Toggle + Simulate Highway Crash */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleSimulatedOffline}
            className={`hidden items-center gap-1.5 rounded-md border px-2.5 py-2 text-xs font-semibold md:inline-flex ${
              isOfflineEffective
                ? 'border-red-700 bg-red-50 text-red-900'
                : 'border-emerald-700 bg-emerald-50 text-emerald-900'
            }`}
          >
            {isOfflineEffective ? <WifiOff className="h-3.5 w-3.5" /> : <Wifi className="h-3.5 w-3.5" />}
            {simulatedOffline
              ? 'SIMULATED OFFLINE'
              : isOfflineEffective
                ? 'BROWSER OFFLINE'
                : 'ONLINE'}
            {pendingQueueCount > 0 && (
              <span className="ml-1 rounded bg-red-700 px-1.5 py-0.5 font-mono text-[10px] text-white">
                {pendingQueueCount}
              </span>
            )}
          </button>

          <div className="relative flex-1 md:flex-none">
            <button
              type="button"
              disabled={presetLoadingId !== null}
              onClick={() => setMenuOpen((prev) => !prev)}
              className="flex w-full items-center justify-center gap-2 rounded-md border border-red-800 bg-red-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-red-800 disabled:opacity-60 sm:text-sm"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{presetLoadingId ? 'Simulating Crash...' : 'Simulate Highway Crash'}</span>
              <ChevronDown className="h-4 w-4 shrink-0" />
            </button>

            {menuOpen && (
              <div className="absolute right-0 mt-2 w-80 rounded-lg border border-slate-300 bg-white p-2 shadow-xl sm:w-96">
                <div className="mb-2 border-b border-slate-200 px-2 pb-1.5">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-900">
                    6 Corridor Crash Presets (Simulated)
                  </p>
                  <p className="text-[11px] text-slate-600">
                    Populates triage, coordinates, and optional ER overload state.
                  </p>
                </div>
                <div className="max-h-96 space-y-1 overflow-y-auto">
                  {CRASH_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={presetLoadingId !== null}
                      onClick={async () => {
                        setMenuOpen(false);
                        await onRunPreset(preset);
                      }}
                      className="w-full rounded-md border border-transparent px-2.5 py-2 text-left hover:border-slate-300 hover:bg-slate-50"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-950">{preset.name}</span>
                        {preset.simulateOffline && (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-900">
                            OFFLINE
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] leading-snug text-slate-600">
                        {preset.description}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
