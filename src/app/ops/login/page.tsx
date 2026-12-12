'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { Activity, ArrowLeft } from 'lucide-react';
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
    <div className="grid min-h-screen lg:grid-cols-12">
      {/* Left atmospheric image panel (desktop) */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-slate-950 p-10 text-white lg:sticky lg:top-0 lg:col-span-5 lg:flex lg:h-screen">
        <img
          src="/images/corridor-hero.jpg"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-75"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/50 to-slate-950/60"
        />

        <div className="relative z-10 flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 backdrop-blur-md">
            <Activity className="h-4 w-4 text-white" />
          </div>
          <span className="text-sm font-bold tracking-tight">GoldenHour OS</span>
        </div>

        <div className="relative z-10 max-w-sm">
          <p className="text-2xl font-bold leading-snug tracking-tight">
            Officials Portal
          </p>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            Role-isolated workspaces for 108 Dispatch, Receiving ER Desks, and Hospital Admins.
          </p>
          <p className="mt-4 font-mono text-xs text-slate-400">
            SIMULATED hospital data • Prototype RBAC
          </p>
        </div>
      </div>

      {/* Right minimal login workspace */}
      <div className="flex flex-col justify-between bg-slate-50 px-5 py-6 sm:px-10 lg:col-span-7">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-950"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Home
          </Link>
          <span className="font-mono text-xs text-slate-400">SIMULATED DATA</span>
        </div>

        <div className="mx-auto my-8 w-full max-w-xl space-y-8">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-950">Sign in</h1>
            <p className="mt-1 text-sm text-slate-500">
              Use a one-click demo role below or enter official credentials.
            </p>
          </div>

          <JudgeDemoBar />

          <div className="relative">
            <div className="absolute inset-0 flex items-center" aria-hidden="true">
              <div className="w-full border-t border-slate-200" />
            </div>
            <div className="relative flex justify-center">
              <span className="bg-slate-50 px-3 text-xs font-medium text-slate-400">
                or sign in with email
              </span>
            </div>
          </div>

          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <div>
              <label htmlFor="email" className="block text-sm font-semibold text-slate-700">
                Email
              </label>
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="demo-dispatch@goldenhour.local"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-950 placeholder:text-slate-400"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-semibold text-slate-700">
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-950"
              />
            </div>

            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-900">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
            >
              {submitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        </div>

        <p className="text-center text-xs text-slate-400">
          GoldenHour OS • Bengaluru North/NW Corridor
        </p>
      </div>
    </div>
  );
}

export default function OpsLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
          Loading...
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
