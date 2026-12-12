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
      : 'border-slate-200 bg-slate-100/90 text-slate-600';

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium tracking-wide ${styles}`}
    >
      {text}
    </span>
  );
}
