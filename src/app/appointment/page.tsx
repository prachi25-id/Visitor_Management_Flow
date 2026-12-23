'use client';

import { useState, useEffect } from 'react';
import { ArrowLeft, Calendar, CheckCircle2, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';

export default function AppointmentPage() {
  const [submitting, setSubmitting] = useState(false);
  const [createdCode, setCreatedCode] = useState('');
  const [user, setUser] = useState<{ username: string; name: string } | null>(null);
  const [form, setForm] = useState({
    visitorName: '',
    visitorPhone: '',
    visitorIdCard: '',
    company: '',
    visitorType: 'customer',
    visitObject: '',
    visitPurpose: '',
    appointmentDate: new Date().toISOString().slice(0, 10),
    appointmentTime: '10:00',
    notes: '',
  });

  useEffect(() => {
    fetch('/api/auth/me')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.username) setUser(data);
      })
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          visitorCount: 1,
          applicantId: user?.username || 'staff',
          applicantName: user?.name || 'Staff',
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setCreatedCode(data.visitorCode || `#${data.id}`);
        toast.success('Pre-registration created.');
        setForm({
          visitorName: '',
          visitorPhone: '',
          visitorIdCard: '',
          company: '',
          visitorType: 'customer',
          visitObject: '',
          visitPurpose: '',
          appointmentDate: new Date().toISOString().slice(0, 10),
          appointmentTime: '10:00',
          notes: '',
        });
      } else {
        toast.error(data.error || 'Failed to create pre-registration.');
      }
    } catch {
      toast.error('Network error while creating pre-registration.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back
          </Button>
        </Link>
        <div className="flex items-center gap-2">
          <Calendar className="h-5 w-5 text-indigo-600" />
          <h1 className="text-2xl font-bold">Staff Visitor Pre-Registration</h1>
        </div>
      </div>

      {createdCode && (
        <Card className="border-emerald-200 bg-emerald-50/70">
          <CardContent className="p-4 flex items-center gap-3 text-emerald-900 text-sm">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
            <span>
              Pre-registration created with Reference Code <strong className="font-mono">{createdCode}</strong>.
            </span>
          </CardContent>
        </Card>
      )}

      <Card className="border-slate-200 dark:border-slate-800">
        <CardHeader>
          <CardTitle className="text-base">Visitor Details</CardTitle>
          <CardDescription>
            Pre-register an expected visitor for Identiqa Technologies.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="visitorName">Full Name *</Label>
              <Input
                id="visitorName"
                required
                value={form.visitorName}
                onChange={(e) => setForm({ ...form, visitorName: e.target.value })}
                placeholder="Visitor full name"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="visitorPhone">Mobile Number *</Label>
              <Input
                id="visitorPhone"
                required
                value={form.visitorPhone}
                onChange={(e) => setForm({ ...form, visitorPhone: e.target.value })}
                placeholder="+91 9876543210"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="company">Company / Organization *</Label>
              <Input
                id="company"
                required
                value={form.company}
                onChange={(e) => setForm({ ...form, company: e.target.value })}
                placeholder="Company name"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="visitObject">Person to Meet (Host Name) *</Label>
              <Input
                id="visitObject"
                required
                value={form.visitObject}
                onChange={(e) => setForm({ ...form, visitObject: e.target.value })}
                placeholder="Enter host name"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="visitorType">Visitor Category *</Label>
              <Select
                value={form.visitorType}
                onValueChange={(v) => setForm({ ...form, visitorType: v })}
              >
                <SelectTrigger id="visitorType">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="customer">Client / Business Partner</SelectItem>
                  <SelectItem value="supplier">Vendor / Supplier</SelectItem>
                  <SelectItem value="applicant">Interview Candidate</SelectItem>
                  <SelectItem value="delivery">Delivery / Logistics</SelectItem>
                  <SelectItem value="government">Government / Auditor</SelectItem>
                  <SelectItem value="visit">General Guest</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="visitorIdCard">ID Reference (Optional)</Label>
              <Input
                id="visitorIdCard"
                value={form.visitorIdCard}
                onChange={(e) => setForm({ ...form, visitorIdCard: e.target.value })}
                placeholder="Optional ID reference"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="appointmentDate">Expected Date *</Label>
              <Input
                id="appointmentDate"
                type="date"
                required
                value={form.appointmentDate}
                onChange={(e) => setForm({ ...form, appointmentDate: e.target.value })}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="appointmentTime">Expected Time *</Label>
              <Input
                id="appointmentTime"
                type="time"
                required
                value={form.appointmentTime}
                onChange={(e) => setForm({ ...form, appointmentTime: e.target.value })}
              />
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor="visitPurpose">Purpose of Visit *</Label>
              <Textarea
                id="visitPurpose"
                required
                rows={2}
                value={form.visitPurpose}
                onChange={(e) => setForm({ ...form, visitPurpose: e.target.value })}
                placeholder="Meeting or visit purpose"
              />
            </div>

            <div className="md:col-span-2 flex justify-end">
              <Button type="submit" disabled={submitting} className="bg-slate-900 hover:bg-slate-800 text-white">
                {submitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Submitting...
                  </>
                ) : (
                  'Create Pre-Registration'
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
