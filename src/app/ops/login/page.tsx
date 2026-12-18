'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { ArrowLeft, ArrowRight, LockKeyhole, MapPin, Play } from 'lucide-react';
import { Brand } from '../../../components/Brand';
import { JudgeDemoBar } from '../../../components/JudgeDemoBar';
import { getRoleHomePath, loginWithCredentials } from '../../../lib/authClient';

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get('next');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const profile = await loginWithCredentials(email.trim(), password.trim());
      const roleHome = getRoleHomePath(profile.role);
      const target = nextPath && nextPath.startsWith(roleHome) ? nextPath : roleHome;
      router.push(target);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="gh-ops">
      <header className="gh-ops-top">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <Brand />
          <Link href="/" className="gh-button gh-button-dark">
            <ArrowLeft size={16} aria-hidden="true" /> Home
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-4 pb-10 pt-6 sm:px-6 sm:pt-10">
        <div className="gh-panel grid overflow-hidden md:grid-cols-2">
          <div className="p-5 sm:p-10">
            <div className="gh-demo-icon mb-5"><LockKeyhole size={20} aria-hidden="true" /></div>
            <h1 className="gh-page-title">Officials sign in</h1>
            <p className="mt-2 text-sm text-[var(--gh-muted)]">Use your assigned account to open your workspace.</p>
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label htmlFor="email" className="mb-1.5 block text-sm font-semibold">Official email</label>
                <input
                  id="email" type="email" required autoComplete="email" value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="official@hospital.org" className="gh-field"
                />
              </div>
              <div>
                <label htmlFor="password" className="mb-1.5 block text-sm font-semibold">Password</label>
                <input
                  id="password" type="password" required autoComplete="current-password" value={password}
                  onChange={(e) => setPassword(e.target.value)} className="gh-field"
                />
              </div>
              {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">{error}</p>}
              <button type="submit" disabled={submitting} className="gh-button gh-button-primary w-full">
                {submitting ? 'Signing in…' : 'Sign in'} <ArrowRight size={16} aria-hidden="true" />
              </button>
            </form>
          </div>
          <aside className="gh-auth-visual hidden flex-col justify-end p-8 text-white md:flex">
            <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-[var(--gh-gold)]">
              <MapPin size={17} aria-hidden="true" /> NH-44 / NH-48
            </p>
            <p className="text-2xl font-bold tracking-tight">Bengaluru North &amp; Northwest</p>
            <p className="mt-2 text-sm text-stone-200">Prototype corridor with simulated hospital readiness and mock ER handovers.</p>
          </aside>
        </div>
        <div className="gh-panel flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="text-sm text-[var(--gh-muted)]">Follow a sample crash from report through dispatch to the receiving ER. No sign-in required.</p>
          <Link href="/demo" className="gh-button gh-button-light"><Play size={15} aria-hidden="true" /> Run guided demo</Link>
        </div>
        <JudgeDemoBar />
      </main>
    </div>
  );
}

export default function OpsLoginPage() {
  return (
    <Suspense fallback={<div className="gh-ops grid place-items-center" role="status">Loading sign-in…</div>}>
      <LoginFormContent />
    </Suspense>
  );
}
