'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { KeyRound, Eye, EyeOff, CheckCircle2, XCircle, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { IdentiqaBrand, IdentiqaFooter } from '@/components/brand/identiqa-brand';

export default function ChangePasswordPage() {
  return (
    <React.Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50">
          <div className="animate-pulse text-slate-400">Loading...</div>
        </div>
      }
    >
      <ChangePasswordContent />
    </React.Suspense>
  );
}

function ChangePasswordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const forceChange = searchParams.get('force') === 'true';

  const [isLoading, setIsLoading] = React.useState(false);
  const [showOld, setShowOld] = React.useState(false);
  const [showNew, setShowNew] = React.useState(false);
  const [formData, setFormData] = React.useState({
    oldPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  const [policy, setPolicy] = React.useState({
    minLength: 8,
    requireUppercase: true,
    requireLowercase: true,
    requireNumber: true,
    requireSpecialChar: true,
  });

  React.useEffect(() => {
    fetch('/api/auth/password-policy')
      .then((res) => res.json())
      .then((data) => {
        if (data?.minLength) setPolicy(data);
      })
      .catch(() => {});
  }, []);

  const validation = {
    length: formData.newPassword.length >= policy.minLength,
    uppercase: !policy.requireUppercase || /[A-Z]/.test(formData.newPassword),
    lowercase: !policy.requireLowercase || /[a-z]/.test(formData.newPassword),
    number: !policy.requireNumber || /[0-9]/.test(formData.newPassword),
    special: !policy.requireSpecialChar || /[!@#$%^&*()_+\-=\[\]{}|;:,.<>?]/.test(formData.newPassword),
  };

  const isPasswordValid = Object.values(validation).every(Boolean);
  const passwordsMatch = formData.newPassword === formData.confirmPassword && formData.confirmPassword.length > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPasswordValid) {
      toast.error('Password does not meet complexity requirements.');
      return;
    }
    if (!passwordsMatch) {
      toast.error('Passwords do not match.');
      return;
    }

    setIsLoading(true);
    try {
      const response = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          oldPassword: formData.oldPassword,
          newPassword: formData.newPassword,
          forceChange,
        }),
      });
      if (response.ok) {
        toast.success('Password updated. Redirecting...');
        setTimeout(() => {
          window.location.href = '/';
        }, 800);
      } else {
        const err = await response.json();
        toast.error(err.error || 'Failed to update password.');
      }
    } catch {
      toast.error('Network error while updating password.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
      <div className="flex-1 flex flex-col items-center justify-center p-6">
        <div className="mb-6">
          <IdentiqaBrand />
        </div>
        <Card className="w-full max-w-md border-slate-200 dark:border-slate-800">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-indigo-600" />
              Change Password
            </CardTitle>
            <CardDescription>
              {forceChange
                ? 'You must update your initial password before accessing Identiqa consoles.'
                : 'Choose a strong password for your account.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {forceChange && (
              <div className="mb-4 rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                Password update required on first sign-in.
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {!forceChange && (
                <div className="space-y-1.5">
                  <Label>Current Password</Label>
                  <div className="relative">
                    <Input
                      type={showOld ? 'text' : 'password'}
                      required
                      value={formData.oldPassword}
                      onChange={(e) => setFormData({ ...formData, oldPassword: e.target.value })}
                    />
                    <button
                      type="button"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                      onClick={() => setShowOld(!showOld)}
                    >
                      {showOld ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <Label>New Password</Label>
                <div className="relative">
                  <Input
                    type={showNew ? 'text' : 'password'}
                    required
                    value={formData.newPassword}
                    onChange={(e) => setFormData({ ...formData, newPassword: e.target.value })}
                  />
                  <button
                    type="button"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                    onClick={() => setShowNew(!showNew)}
                  >
                    {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Confirm New Password</Label>
                <Input
                  type="password"
                  required
                  value={formData.confirmPassword}
                  onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                />
              </div>

              <div className="rounded-lg bg-slate-50 border p-3 space-y-1 text-xs">
                {[
                  { ok: validation.length, label: `At least ${policy.minLength} characters` },
                  { ok: validation.uppercase, label: 'At least 1 uppercase letter' },
                  { ok: validation.lowercase, label: 'At least 1 lowercase letter' },
                  { ok: validation.number, label: 'At least 1 number' },
                  { ok: validation.special, label: 'At least 1 special character' },
                  { ok: passwordsMatch, label: 'Confirmation matches' },
                ].map((rule) => (
                  <div
                    key={rule.label}
                    className={cn('flex items-center gap-1.5', rule.ok ? 'text-emerald-700' : 'text-slate-500')}
                  >
                    {rule.ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
                    <span>{rule.label}</span>
                  </div>
                ))}
              </div>

              <div className="flex gap-2">
                {!forceChange && (
                  <Button type="button" variant="outline" onClick={() => router.back()} className="flex-1">
                    Cancel
                  </Button>
                )}
                <Button type="submit" disabled={isLoading || !isPasswordValid || !passwordsMatch} className="flex-1">
                  {isLoading ? 'Updating...' : 'Update Password'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
      <IdentiqaFooter />
    </div>
  );
}
