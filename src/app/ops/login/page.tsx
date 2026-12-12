'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { Activity, ArrowLeft, Lock } from 'lucide-react';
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
      const profile = await loginWithCredentials(email, password);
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
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-slate-950 text-white">
              <Activity className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-slate-950">GoldenHour OS — Officials Login</h1>
              <p className="text-[11px] text-slate-600">
                108 Dispatch • Receiving ER Desk • Hospital Admin
              </p>
            </div>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Home
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
        <JudgeDemoBar />

        <section className="rounded-lg border border-slate-300 bg-white p-6">
          <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
            <Lock className="h-4 w-4 text-slate-800" />
            <h2 className="text-base font-bold text-slate-950">Official Account Sign In</h2>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div>
              <label htmlFor="email" className="block text-xs font-bold uppercase text-slate-700">
                Official Email
              </label>
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="operator@108.karnataka.gov.in"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-950"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-xs font-bold uppercase text-slate-700"
              >
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-950"
              />
            </div>

            {error && (
              <div className="rounded-md border border-red-700 bg-red-50 px-3 py-2 text-xs font-semibold text-red-900">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-md bg-slate-950 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {submitting ? 'Verifying Credentials...' : 'Sign In'}
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}

export default function OpsLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-xs text-slate-600">
          Loading Officials Login...
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
