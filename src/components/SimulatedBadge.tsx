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
      ? 'border-amber-300 bg-amber-50/80 text-amber-900'
      : 'border-slate-200 bg-slate-100/90 text-slate-700';

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${styles}`}
    >
      {text}
    </span>
  );
}
