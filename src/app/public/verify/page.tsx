'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  CheckCircle2,
  XCircle,
  Clock,
  Building2,
  UserCheck,
  Calendar,
  ShieldCheck,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { IdentiqaBrand, IdentiqaFooter } from '@/components/brand/identiqa-brand';

interface VerifyPassResponse {
  valid: boolean;
  error?: string;
  passCode?: string;
  passStatus?: string;
  issuedAt?: string;
  validFrom?: string;
  expiresAt?: string;
  usedAt?: string | null;
  visitor?: {
    visitorCode?: string | null;
    fullName: string;
    company?: string | null;
    department?: string | null;
    personToMeet: string;
    purposeOfVisit?: string | null;
    visitDate: string;
    visitTime?: string | null;
    appointmentStatus: string;
    approvedBy?: string | null;
    photoData?: string | null;
  };
}

function VerifyPassContent() {
  const searchParams = useSearchParams();
  const code = searchParams.get('code') || '';
  const token = searchParams.get('token') || '';
  const [loading, setLoading] = useState(Boolean(token));
  const [data, setData] = useState<VerifyPassResponse | null>(null);

  useEffect(() => {
    if (!token) return;

    fetch(
      `/api/qr-pass/public-verify?code=${encodeURIComponent(code)}&token=${encodeURIComponent(token)}`,
      { cache: 'no-store' }
    )
      .then((res) => res.json())
      .then((json) => setData(json))
      .catch(() => setData({ valid: false, error: 'Unable to verify pass right now.' }))
      .finally(() => setLoading(false));
  }, [code, token]);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="container mx-auto max-w-3xl px-4 py-4 flex items-center justify-between gap-3">
          <IdentiqaBrand />
          <Link href="/public/appointment">
            <Button variant="outline" size="sm">
              Visitor Registration
            </Button>
          </Link>
        </div>
      </header>

      <main className="flex-1 container mx-auto max-w-xl px-4 py-8">
        {loading ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-slate-500">
              Verifying Identiqa Visitor Pass...
            </CardContent>
          </Card>
        ) : !token ? (
          <Alert variant="destructive">
            <XCircle className="h-4 w-4" />
            <AlertTitle>Invalid Visitor Pass</AlertTitle>
            <AlertDescription>Missing QR pass token.</AlertDescription>
          </Alert>
        ) : !data?.visitor ? (
          <Alert variant="destructive">
            <XCircle className="h-4 w-4" />
            <AlertTitle>Invalid Visitor Pass</AlertTitle>
            <AlertDescription>{data?.error || 'Pass could not be verified.'}</AlertDescription>
          </Alert>
        ) : (
          <Card className="border-2 border-slate-900 shadow-lg overflow-hidden">
            <CardHeader className="bg-slate-900 text-white">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-lg">Verified Identiqa Visitor Pass</CardTitle>
                  <CardDescription className="text-slate-300 font-mono text-xs mt-0.5">
                    {data.passCode}
                  </CardDescription>
                </div>
                <Badge
                  className={
                    data.valid
                      ? 'bg-emerald-500 text-white border-0'
                      : 'bg-amber-500 text-white border-0'
                  }
                >
                  {data.passStatus}
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="p-6 space-y-5 bg-white text-slate-900">
              {data.valid ? (
                <Alert className="border-emerald-200 bg-emerald-50 text-emerald-950">
                  <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                  <AlertTitle>Approved Active Pass</AlertTitle>
                  <AlertDescription>
                    Valid for single-entry check-in at Identiqa Technologies Security Gate.
                  </AlertDescription>
                </Alert>
              ) : (
                <Alert variant="destructive">
                  <XCircle className="h-4 w-4" />
                  <AlertTitle>Pass Status: {data.passStatus}</AlertTitle>
                  <AlertDescription>
                    This pass is not active for new entry ({data.visitor.appointmentStatus}).
                  </AlertDescription>
                </Alert>
              )}

              <div className="flex items-center gap-4">
                {data.visitor.photoData ? (
                  <img
                    src={data.visitor.photoData}
                    alt={data.visitor.fullName}
                    className="h-16 w-16 rounded-xl object-cover border"
                  />
                ) : (
                  <div className="h-16 w-16 rounded-xl bg-slate-100 border flex items-center justify-center text-xl font-bold text-slate-700">
                    {data.visitor.fullName.charAt(0).toUpperCase()}
                  </div>
                )}
                <div>
                  <h2 className="text-xl font-bold">{data.visitor.fullName}</h2>
                  <p className="text-sm text-slate-600 flex items-center gap-1.5">
                    <Building2 className="h-4 w-4 text-slate-400" />
                    {data.visitor.company || 'Guest Visitor'}
                  </p>
                  {data.visitor.visitorCode && (
                    <p className="text-xs font-mono text-slate-500 mt-0.5">
                      Ref: {data.visitor.visitorCode}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 border-t pt-4 text-sm">
                <div>
                  <span className="text-xs text-slate-400 block">Person to Meet</span>
                  <span className="font-semibold flex items-center gap-1 mt-0.5">
                    <UserCheck className="h-4 w-4 text-slate-500" />
                    {data.visitor.personToMeet}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-400 block">Department</span>
                  <span className="font-semibold mt-0.5 block">
                    {data.visitor.department || 'General'}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-400 block">Visit Date & Time</span>
                  <span className="font-semibold flex items-center gap-1 mt-0.5">
                    <Calendar className="h-4 w-4 text-slate-500" />
                    {new Date(data.visitor.visitDate).toLocaleDateString('en-IN')} · {data.visitor.visitTime || '-'}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-400 block">Valid Until</span>
                  <span className="font-semibold flex items-center gap-1 mt-0.5">
                    <Clock className="h-4 w-4 text-slate-500" />
                    {data.expiresAt ? new Date(data.expiresAt).toLocaleString('en-IN') : '-'}
                  </span>
                </div>
                {data.visitor.purposeOfVisit && (
                  <div className="col-span-2">
                    <span className="text-xs text-slate-400 block">Purpose of Visit</span>
                    <span className="font-medium">{data.visitor.purposeOfVisit}</span>
                  </div>
                )}
              </div>

              <div className="rounded-lg bg-slate-50 border px-3 py-2 text-xs text-slate-600 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  Approved by {data.visitor.approvedBy || 'Reception Desk'}
                </span>
                <span>Identiqa Technologies</span>
              </div>
            </CardContent>
          </Card>
        )}
      </main>

      <IdentiqaFooter />
    </div>
  );
}

export default function PublicVerifyPassPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-slate-500">Verifying pass...</div>}>
      <VerifyPassContent />
    </Suspense>
  );
}
