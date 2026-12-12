import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'GoldenHour OS — Capability-Weighted Trauma Routing PoC',
  description:
    'Deterministic pre-hospital triage, capability-weighted trauma routing, offline SMS fallback, and PM-RAHAT-style mock handover prototype.',
  manifest: '/manifest.json',
};

export const viewport: Viewport = {
  themeColor: '#0f172a',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-950 antialiased">{children}</body>
    </html>
  );
}
