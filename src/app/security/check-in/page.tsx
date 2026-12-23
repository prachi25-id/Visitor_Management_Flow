'use client';

import { ArrowLeft, LogIn } from 'lucide-react';
import Link from 'next/link';
import VisitorCheckIn from '@/components/security/visitor-check-in';

export default function CheckInPage() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link href="/security">
            <button className="inline-flex items-center justify-center rounded-md px-3 py-2 text-sm font-medium transition-colors hover:bg-slate-100 dark:hover:bg-slate-800">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back
            </button>
          </Link>
          <div className="flex items-center gap-2">
            <LogIn className="h-5 w-5 text-emerald-600" />
            <h1 className="text-2xl font-bold">Visitor Check-In</h1>
          </div>
        </div>
      </div>

      <div className="max-w-3xl">
        <div className="rounded-xl border bg-white dark:bg-slate-900 p-6">
          <div className="mb-6">
            <h2 className="text-lg font-semibold">Manual Gate Check-In</h2>
            <p className="text-sm text-muted-foreground">
              Search approved visitors and record check-in at Identiqa reception.
            </p>
          </div>
          <VisitorCheckIn defaultMode="checkin" />
        </div>
      </div>
    </div>
  );
}
