'use client';

interface SimulatedBadgeProps {
  label?: string;
  variant?: 'simulated' | 'mock';
}

export function SimulatedBadge({
  label,
  variant = 'simulated',
}: SimulatedBadgeProps) {
  const text = label ?? (variant === 'mock' ? 'PM-RAHAT-style mock packet' : 'SIMULATED');
  const styles =
    variant === 'mock'
      ? 'border-amber-300 bg-amber-50 text-amber-900'
      : 'border-slate-200 bg-slate-50 text-slate-600';

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-xs font-medium ${styles}`}
    >
      {text}
    </span>
  );
}
