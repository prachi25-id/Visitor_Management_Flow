'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function HomePage() {
  const router = useRouter();

  useEffect(() => {
    fetch('/api/auth/me')
      .then((res) => (res.ok ? res.json() : null))
      .then((user) => {
        if (!user) {
          router.replace('/public/appointment');
          return;
        }
        if (user.role === 'admin') router.replace('/admin');
        else router.replace('/public/appointment');
      })
      .catch(() => router.replace('/public/appointment'));
  }, [router]);

  return (
    <div className="py-16 text-center text-sm text-slate-500">
      Loading Identiqa Visitor Management System...
    </div>
  );
}
