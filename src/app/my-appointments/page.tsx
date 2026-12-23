'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Calendar, Plus, Clock, CheckCircle2, XCircle, Building2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

interface Appointment {
  id: number;
  visitorCode?: string;
  visitorName: string;
  visitorPhone: string;
  company?: string;
  visitObject: string;
  visitPurpose: string;
  appointmentDate: string;
  appointmentTime: string;
  status: string;
}

export default function MyAppointmentsPage() {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/my-appointments', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => setAppointments(Array.isArray(data) ? data : []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Calendar className="h-6 w-6 text-indigo-600" />
            My Appointments
          </h1>
          <p className="text-sm text-slate-500">
            Visitors scheduled to meet you or pre-registered by your account.
          </p>
        </div>
        <Link href="/appointment">
          <Button size="sm" className="bg-slate-900 hover:bg-slate-800 text-white">
            <Plus className="mr-2 h-4 w-4" />
            Pre-Register Visitor
          </Button>
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Scheduled Visits ({appointments.length})</CardTitle>
          <CardDescription>Live approval & gate status</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="py-8 text-center text-sm text-slate-500">Loading appointments...</p>
          ) : appointments.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">No appointments found.</p>
          ) : (
            <div className="space-y-3">
              {appointments.map((apt) => (
                <div
                  key={apt.id}
                  className="rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{apt.visitorName}</span>
                      {apt.visitorCode && (
                        <span className="font-mono text-xs text-slate-500">{apt.visitorCode}</span>
                      )}
                      <Badge variant="outline">{apt.status}</Badge>
                    </div>
                    <p className="text-xs text-slate-500 flex flex-wrap gap-3">
                      <span className="flex items-center gap-1">
                        <Building2 className="h-3.5 w-3.5" />
                        {apt.company || 'Guest'}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {new Date(apt.appointmentDate).toLocaleDateString('en-IN')} · {apt.appointmentTime}
                      </span>
                      <span>Purpose: {apt.visitPurpose}</span>
                    </p>
                  </div>
                  <div className="text-xs text-slate-500">
                    {apt.status === 'APPROVED' || apt.status === 'scheduled' ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                        <CheckCircle2 className="h-4 w-4" /> Approved
                      </span>
                    ) : apt.status === 'REJECTED' || apt.status === 'rejected' ? (
                      <span className="inline-flex items-center gap-1 text-red-600 font-medium">
                        <XCircle className="h-4 w-4" /> Rejected
                      </span>
                    ) : (
                      <span>{apt.status}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
