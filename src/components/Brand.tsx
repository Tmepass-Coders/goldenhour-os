import Link from 'next/link';
import { Activity } from 'lucide-react';

export function Brand() {
  return (
    <Link href="/" className="gh-brand" aria-label="GoldenHour OS home">
      <span className="gh-brand-mark"><Activity size={22} aria-hidden="true" /></span>
      <span>GoldenHour <span className="gh-brand-os">OS</span></span>
    </Link>
  );
}
