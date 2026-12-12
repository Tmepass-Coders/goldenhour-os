'use client';

interface SimulatedBadgeProps {
  label?: string;
  variant?: 'simulated' | 'mock';
}

export function SimulatedBadge({
  label,
  variant = 'simulated',
}: SimulatedBadgeProps) {
  const text = label ?? (variant === 'mock' ? 'MOCK — NOT REAL e-DAR' : 'SIMULATED');
  const styles =
    variant === 'mock'
      ? 'border-amber-700 bg-amber-50 text-amber-900'
      : 'border-slate-400 bg-slate-100 text-slate-800';

  return (
    <span
      className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide ${styles}`}
    >
      {text}
    </span>
  );
}
