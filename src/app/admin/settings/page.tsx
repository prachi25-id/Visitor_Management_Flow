'use client';

import React, { useEffect, useState } from 'react';
import { Settings, Save, Smartphone, ShieldCheck, Clock } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { toast } from 'sonner';

export default function AdminSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reviewEnabled, setReviewEnabled] = useState(true);
  const [qrPassExpiryHours, setQrPassExpiryHours] = useState(12);
  const [dataRetentionDays, setDataRetentionDays] = useState(90);
  const [otpProvider, setOtpProvider] = useState('twilio');
  const [otpStatus, setOtpStatus] = useState<{
    provider: string;
    configured: boolean;
    trialNotice: string;
  } | null>(null);

  useEffect(() => {
    fetch('/api/admin/settings', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          setReviewEnabled(Boolean(data.reviewEnabled));
          setQrPassExpiryHours(Number(data.qrPassExpiryHours || 12));
          setDataRetentionDays(Number(data.dataRetentionDays || 90));
          setOtpProvider(data.otpProvider || 'twilio');
          setOtpStatus(data.otpProviderStatus || null);
        }
      })
      .catch(() => toast.error('Failed to load application settings.'))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reviewEnabled,
          qrPassExpiryHours,
          dataRetentionDays,
          otpProvider,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        toast.success('Application settings saved.');
      } else {
        toast.error(data.error || 'Failed to save settings.');
      }
    } catch {
      toast.error('Network error while saving settings.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="py-12 text-center text-sm text-slate-500">Loading settings...</div>;
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50 flex items-center gap-2">
          <Settings className="h-6 w-6 text-slate-700" />
          Application Settings
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Configure approval workflow, QR pass validity, data retention, and OTP verification provider.
        </p>
      </div>

      <Card className="border-slate-200 dark:border-slate-800">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            Visitor Approval & Pass Policy
          </CardTitle>
          <CardDescription>Control how public visitor registrations are reviewed and issued passes.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex items-center justify-between gap-4 rounded-xl border p-4">
            <div>
              <Label className="text-sm font-semibold">Mandatory Receptionist Approval</Label>
              <p className="text-xs text-slate-500 mt-0.5">
                Public visitor registrations always enter PENDING_APPROVAL and require receptionist approval before QR generation.
              </p>
            </div>
            <Switch checked={reviewEnabled} onCheckedChange={setReviewEnabled} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="qrExpiry" className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-slate-500" />
                QR Pass Validity (Hours)
              </Label>
              <Input
                id="qrExpiry"
                type="number"
                min={1}
                max={168}
                value={qrPassExpiryHours}
                onChange={(e) => setQrPassExpiryHours(Number(e.target.value))}
              />
              <p className="text-xs text-slate-500">Valid window after approval (1 - 168 hours).</p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="retentionDays">Visitor Data Retention (Days)</Label>
              <Input
                id="retentionDays"
                type="number"
                min={7}
                max={3650}
                value={dataRetentionDays}
                onChange={(e) => setDataRetentionDays(Number(e.target.value))}
              />
              <p className="text-xs text-slate-500">Retention policy for PII minimization (7 - 3650 days).</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="border-slate-200 dark:border-slate-800">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-indigo-600" />
            SMS OTP Provider
          </CardTitle>
          <CardDescription>
            Modular OTP provider adapter. Credentials are strictly kept in backend environment variables.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-1 flex-1">
              <Label>Active Provider</Label>
              <Select value={otpProvider} onValueChange={setOtpProvider}>
                <SelectTrigger className="max-w-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="twilio">Twilio Verify (Active)</SelectItem>
                  <SelectItem value="msg91">MSG91 (Future Adapter)</SelectItem>
                  <SelectItem value="fast2sms">Fast2SMS (Future Adapter)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {otpStatus && (
              <Badge
                className={
                  otpStatus.configured
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                    : 'bg-red-100 text-red-800 border-red-200'
                }
              >
                {otpStatus.configured ? 'Backend Env Configured' : 'Not Configured'}
              </Badge>
            )}
          </div>

          {otpStatus && (
            <Alert>
              <AlertTitle>Trial Account Notice</AlertTitle>
              <AlertDescription className="text-xs">{otpStatus.trialNotice}</AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button onClick={handleSave} disabled={saving} className="bg-slate-900 hover:bg-slate-800 text-white">
          <Save className="mr-2 h-4 w-4" />
          {saving ? 'Saving...' : 'Save Settings'}
        </Button>
      </div>
    </div>
  );
}
