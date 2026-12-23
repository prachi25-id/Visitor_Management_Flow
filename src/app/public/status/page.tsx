'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { RefreshCw, Clock, XCircle, CheckCircle2, Search, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { IdentiqaBrand, IdentiqaFooter } from '@/components/brand/identiqa-brand';
import { VisitorPassCard, type VisitorPassCardData } from '@/components/visitor/visitor-pass-card';

interface StatusResponse {
  visitorCode: string;
  visitorName: string;
  maskedPhone: string;
  company?: string;
  department?: string;
  personToMeet: string;
  purposeOfVisit: string;
  appointmentDate: string;
  appointmentTime: string;
  status: string;
  rejectionReason?: string | null;
  approvedAt?: string | null;
  approvedBy?: string | null;
  qrPass?: {
    passCode: string;
    status: string;
    issuedAt: string;
    validFrom: string;
    expiresAt: string;
    qrDataUrl: string;
  } | null;
}

function StatusPortalContent() {
  const searchParams = useSearchParams();
  const [code, setCode] = useState(searchParams.get('code') || '');
  const [token, setToken] = useState(searchParams.get('token') || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<StatusResponse | null>(null);

  const fetchStatus = async (c: string, t: string) => {
    if (!c.trim() || !t.trim()) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch(
        `/api/visitors/status?code=${encodeURIComponent(c.trim())}&token=${encodeURIComponent(t.trim())}`,
        { cache: 'no-store' }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Unable to find registration.');
        setResult(null);
      } else {
        setResult(data);
      }
    } catch {
      setError('Network error while checking status.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const qCode = searchParams.get('code');
    const qToken = searchParams.get('token');
    if (qCode && qToken) {
      setCode(qCode);
      setToken(qToken);
      fetchStatus(qCode, qToken);
      return;
    }

    try {
      const saved = sessionStorage.getItem('identiqa_last_visit');
      if (saved) {
        const parsed = JSON.parse(saved) as { code?: string; token?: string };
        if (parsed.code && parsed.token) {
          setCode(parsed.code);
          setToken(parsed.token);
          fetchStatus(parsed.code, parsed.token);
        }
      }
    } catch {}
  }, [searchParams]);

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    fetchStatus(code, token);
  };

  const passCardData: VisitorPassCardData | null =
    result && result.qrPass
      ? {
          passCode: result.qrPass.passCode,
          status: result.qrPass.status,
          issuedAt: result.qrPass.issuedAt,
          validFrom: result.qrPass.validFrom,
          expiresAt: result.qrPass.expiresAt,
          qrDataUrl: result.qrPass.qrDataUrl,
          visitor: {
            visitorCode: result.visitorCode,
            fullName: result.visitorName,
            company: result.company,
            department: result.department,
            personToMeet: result.personToMeet,
            purposeOfVisit: result.purposeOfVisit,
            visitDate: result.appointmentDate,
            visitTime: result.appointmentTime,
            approvedBy: result.approvedBy,
          },
        }
      : null;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 print:hidden">
        <div className="container mx-auto max-w-4xl px-4 py-4 flex items-center justify-between gap-3">
          <IdentiqaBrand />
          <Link href="/public/appointment">
            <Button variant="outline" size="sm">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Visitor Registration
            </Button>
          </Link>
        </div>
      </header>

      <main className="flex-1 container mx-auto max-w-3xl px-4 py-8 space-y-6">
        <Card className="border-slate-200 dark:border-slate-800 print:hidden">
          <CardHeader>
            <CardTitle className="text-lg">Check Registration & QR Pass Status</CardTitle>
            <CardDescription>
              Enter your reference code and private status token from your registration confirmation.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleLookup} className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
              <div className="sm:col-span-2 space-y-1.5">
                <Label htmlFor="code">Reference Code</Label>
                <Input
                  id="code"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="IDQ20261218001"
                  required
                />
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <Label htmlFor="token">Status Token</Label>
                <Input
                  id="token"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="Private status token"
                  required
                />
              </div>
              <Button type="submit" disabled={loading} className="bg-slate-900 hover:bg-slate-800 text-white">
                {loading ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
                {loading ? 'Checking' : 'Lookup'}
              </Button>
            </form>
          </CardContent>
        </Card>

        {error && (
          <Alert variant="destructive">
            <XCircle className="h-4 w-4" />
            <AlertTitle>Unable to Retrieve Status</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {result && (
          <div className="space-y-6">
            {(result.status === 'PENDING_APPROVAL' || result.status === 'pending') && (
              <Alert className="border-amber-200 bg-amber-50 text-amber-950">
                <Clock className="h-4 w-4 text-amber-700" />
                <AlertTitle>Pending Receptionist Approval ({result.visitorCode})</AlertTitle>
                <AlertDescription className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mt-1">
                  <span>
                    Hello {result.visitorName}, your request to meet {result.personToMeet} is awaiting receptionist review.
                    A QR pass will appear here automatically once approved.
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => fetchStatus(code, token)}
                    className="shrink-0"
                  >
                    <RefreshCw className="mr-2 h-3.5 w-3.5" />
                    Refresh Status
                  </Button>
                </AlertDescription>
              </Alert>
            )}

            {(result.status === 'REJECTED' || result.status === 'rejected') && (
              <Alert variant="destructive">
                <XCircle className="h-4 w-4" />
                <AlertTitle>Visit Request Rejected ({result.visitorCode})</AlertTitle>
                <AlertDescription>
                  Reason: {result.rejectionReason || 'Not approved by reception.'}
                </AlertDescription>
              </Alert>
            )}

            {passCardData && (
              <div className="space-y-4">
                <div className="flex items-center justify-between print:hidden">
                  <div className="flex items-center gap-2 text-emerald-700 font-semibold text-sm">
                    <CheckCircle2 className="h-4 w-4" />
                    Visit Approved — Ready for Gate Check-In
                  </div>
                  <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200">
                    {result.status}
                  </Badge>
                </div>
                <VisitorPassCard data={passCardData} />
              </div>
            )}
          </div>
        )}
      </main>

      <div className="print:hidden">
        <IdentiqaFooter />
      </div>
    </div>
  );
}

export default function PublicStatusPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-slate-500">Loading pass portal...</div>}>
      <StatusPortalContent />
    </Suspense>
  );
}
