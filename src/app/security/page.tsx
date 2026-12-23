'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Shield,
  LogOut,
  Users,
  CheckCircle2,
  Clock,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';

interface VisitRecordItem {
  id: number;
  visitorName: string;
  visitorPhone: string;
  visitObject: string;
  visitPurpose: string;
  passNumber: string;
  checkInTime: string;
  checkOutTime: string | null;
  visitStatus: string;
}

export default function SecurityDashboardPage() {
  const [records, setRecords] = useState<VisitRecordItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [checkingOutId, setCheckingOutId] = useState<number | null>(null);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/visit-records', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setRecords(Array.isArray(data) ? data : []);
      }
    } catch {
      toast.error('Failed to load gate records.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRecords();
  }, [loadRecords]);

  const handleCheckout = async (visitRecordId: number) => {
    setCheckingOutId(visitRecordId);
    try {
      const res = await fetch('/api/visit-records/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ visitRecordId }),
      });
      const data = await res.json();
      if (res.ok) {
        toast.success('Visitor checked out successfully.');
        loadRecords();
      } else {
        toast.error(data.error || 'Check-out failed.');
      }
    } catch {
      toast.error('Network error during check-out.');
    } finally {
      setCheckingOutId(null);
    }
  };

  const currentlyInside = records.filter((r) => !r.checkOutTime && r.visitStatus === 'visiting');
  const completedToday = records.filter((r) => {
    if (!r.checkOutTime) return false;
    return new Date(r.checkOutTime).toDateString() === new Date().toDateString();
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50 flex items-center gap-2">
            <Shield className="h-6 w-6 text-emerald-600" />
            Security Guard Gate Console
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Verify approved visitor QR passes, record check-in/check-out, and monitor active visitors on site.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={loadRecords} disabled={loading}>
            <RefreshCw className={`mr-2 h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-slate-200 dark:border-slate-800">
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Visitors Currently Inside</span>
              <Users className="h-4 w-4 text-emerald-600" />
            </CardDescription>
            <CardTitle className="text-3xl">{currentlyInside.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="border-slate-200 dark:border-slate-800">
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Checked Out Today</span>
              <CheckCircle2 className="h-4 w-4 text-blue-600" />
            </CardDescription>
            <CardTitle className="text-3xl">{completedToday.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="border-slate-200 dark:border-slate-800">
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Total Recorded Visits</span>
              <Clock className="h-4 w-4 text-slate-600" />
            </CardDescription>
            <CardTitle className="text-3xl">{records.length}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Currently Inside List */}
      <Card className="border-slate-200 dark:border-slate-800">
        <CardHeader>
          <CardTitle className="text-base">Visitors Currently Inside</CardTitle>
          <CardDescription>Active on-site visitors awaiting check-out</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-slate-500 py-8 text-center">Loading active visitors...</p>
          ) : currentlyInside.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">No visitors currently checked in.</p>
          ) : (
            <div className="space-y-3">
              {currentlyInside.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm">{r.visitorName}</span>
                      <Badge variant="outline" className="font-mono text-xs">{r.passNumber}</Badge>
                      <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200">On Site</Badge>
                    </div>
                    <p className="text-xs text-slate-500">
                      Host: {r.visitObject} · Checked in at {new Date(r.checkInTime).toLocaleString('en-IN')}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleCheckout(r.id)}
                    disabled={checkingOutId === r.id}
                  >
                    <LogOut className="mr-1.5 h-3.5 w-3.5" />
                    {checkingOutId === r.id ? 'Checking Out...' : 'Check Out'}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
