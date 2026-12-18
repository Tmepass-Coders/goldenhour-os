import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'GoldenHour OS | Crash Response & Trauma Routing',
    template: '%s | GoldenHour OS',
  },
  description: 'A Bengaluru corridor prototype for crash reporting, trauma routing, and emergency-room handovers.',
  manifest: '/manifest.json',
  icons: { icon: '/icon.svg' },
};

export const viewport: Viewport = {
  themeColor: '#161817',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans text-[15px] leading-relaxed antialiased">
        {children}
      </body>
    </html>
  );
}
