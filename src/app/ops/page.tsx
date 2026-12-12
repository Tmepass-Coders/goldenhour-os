'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { fetchCurrentOfficial, getRoleHomePath } from '../../lib/authClient';

export default function OpsIndexRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    fetchCurrentOfficial()
      .then((me) => {
        if (!me) {
          router.replace('/ops/login');
        } else {
          router.replace(getRoleHomePath(me.profile.role));
        }
      })
      .catch(() => router.replace('/ops/login'));
  }, [router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 text-xs font-medium text-slate-600">
      Verifying official session and redirecting to your workspace...
    </div>
  );
}
