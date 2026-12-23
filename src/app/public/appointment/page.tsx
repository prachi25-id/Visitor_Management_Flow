'use client';

import React, { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Clock,
  ShieldCheck,
  Smartphone,
  Upload,
  X,
  Loader2,
  ArrowRight,
  AlertTriangle,
  ExternalLink,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { toast } from 'sonner';
import { IdentiqaBrand, IdentiqaFooter } from '@/components/brand/identiqa-brand';

function compressPhoto(file: File, maxDim = 720, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let { width, height } = img;
        if (width > height && width > maxDim) {
          height = Math.round(height * (maxDim / width));
          width = maxDim;
        } else if (height > maxDim) {
          width = Math.round(width * (maxDim / height));
          height = maxDim;
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas unavailable'));
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = e.target?.result as string;
    };
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });
}

export default function VisitorRegistrationPage() {
  const [form, setForm] = useState({
    fullName: '',
    mobileNumber: '',
    email: '',
    company: '',
    personToMeet: '',
    department: '',
    purposeOfVisit: '',
    visitorType: 'customer',
    expectedArrivalDate: new Date().toISOString().slice(0, 10),
    expectedArrivalTime: '10:00',
    idProofType: '',
    idProofNumber: '',
    notes: '',
  });
  const [photoData, setPhotoData] = useState('');
  const photoInputRef = useRef<HTMLInputElement>(null);

  // OTP state
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [otpVerifiedPhone, setOtpVerifiedPhone] = useState('');
  const [verificationToken, setVerificationToken] = useState('');
  const [otpError, setOtpError] = useState('');

  // Submission state
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<{
    visitorCode: string;
    statusLookupToken: string;
    status: string;
    visitorName: string;
    company: string;
    personToMeet: string;
    department: string;
    appointmentDate: string;
    appointmentTime: string;
  } | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleMobileChange = (val: string) => {
    setForm((prev) => ({ ...prev, mobileNumber: val }));
    // Invalidate prior verification if mobile changes
    if (verificationToken) {
      setVerificationToken('');
      setOtpVerifiedPhone('');
      setOtpSent(false);
      setOtpCode('');
    }
    setOtpError('');
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast.error('Please upload a JPEG, PNG, or WebP photograph.');
      return;
    }
    try {
      const compressed = await compressPhoto(file);
      setPhotoData(compressed);
      toast.success('Photograph attached.');
    } catch {
      toast.error('Could not process selected image.');
    }
  };

  const handleSendOtp = async () => {
    setOtpError('');
    if (!form.mobileNumber.trim()) {
      setOtpError('Please enter your Indian mobile number first.');
      return;
    }

    setSendingOtp(true);
    try {
      const res = await fetch('/api/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: form.mobileNumber }),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        setOtpSent(true);
        setCooldown(data.cooldownSeconds || 60);
        toast.success(`OTP sent to ${data.maskedPhone || data.phoneE164}`);
      } else {
        setOtpError(data.message || 'Unable to send OTP.');
        if (data.cooldownSeconds) setCooldown(data.cooldownSeconds);
        toast.error(data.message || 'Failed to send OTP.');
      }
    } catch {
      setOtpError('Network error while sending OTP.');
      toast.error('Network error while sending OTP.');
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyOtp = async () => {
    setOtpError('');
    if (!otpCode.trim()) {
      setOtpError('Enter the OTP received by SMS.');
      return;
    }

    setVerifyingOtp(true);
    try {
      const res = await fetch('/api/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: form.mobileNumber, code: otpCode.trim() }),
      });
      const data = await res.json();

      if (res.ok && data.verified && data.verificationToken) {
        setVerificationToken(data.verificationToken);
        setOtpVerifiedPhone(data.phoneE164);
        toast.success('Mobile number verified via SMS OTP.');
      } else {
        setOtpError(data.message || 'Incorrect or expired OTP.');
        toast.error(data.message || 'OTP verification failed.');
      }
    } catch {
      setOtpError('Network error while verifying OTP.');
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verificationToken) {
      toast.error('Please complete mobile OTP verification before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/visitors/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          photoData: photoData || undefined,
          verificationToken,
        }),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        const record = {
          visitorCode: data.visitorCode,
          statusLookupToken: data.statusLookupToken,
          status: data.status,
          visitorName: data.appointment.visitorName,
          company: data.appointment.company,
          personToMeet: data.appointment.visitObject,
          department: data.appointment.department,
          appointmentDate: data.appointment.appointmentDate,
          appointmentTime: data.appointment.appointmentTime,
        };
        setConfirmation(record);
        try {
          sessionStorage.setItem(
            'identiqa_last_visit',
            JSON.stringify({ code: data.visitorCode, token: data.statusLookupToken })
          );
        } catch {}
        toast.success('Registration submitted! Pending receptionist approval.');
      } else {
        toast.error(data.error || 'Registration failed.');
        if (data.otpRequired) {
          setVerificationToken('');
          setOtpVerifiedPhone('');
        }
      }
    } catch {
      toast.error('Network error while submitting registration.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
      {/* Top Corporate Header */}
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="container mx-auto max-w-4xl px-4 py-4 flex flex-wrap items-center justify-between gap-3">
          <IdentiqaBrand />
          <div className="flex items-center gap-2">
            <Link href="/public/status">
              <Button variant="outline" size="sm">
                Check Pass Status
              </Button>
            </Link>
            <Link href="/login">
              <Button variant="ghost" size="sm">
                Staff Login
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 container mx-auto max-w-3xl px-4 py-8">
        {confirmation ? (
          <Card className="border-slate-200 dark:border-slate-800 shadow-sm">
            <CardHeader className="border-b border-slate-100 dark:border-slate-800 pb-5">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center">
                    <Clock className="h-5 w-5" />
                  </div>
                  <div>
                    <CardTitle className="text-xl">Registration Submitted</CardTitle>
                    <CardDescription>
                      Identiqa Visitor Management System · Pending Receptionist Approval
                    </CardDescription>
                  </div>
                </div>
                <Badge className="bg-amber-100 text-amber-800 border-amber-200">
                  {confirmation.status}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="pt-6 space-y-6">
              <Alert className="border-amber-200 bg-amber-50/70 text-amber-950">
                <Clock className="h-4 w-4 text-amber-700" />
                <AlertTitle>Receptionist Approval Pending</AlertTitle>
                <AlertDescription>
                  Your mobile number has been verified. Your QR Visitor Pass will be generated only after
                  our Front Desk Receptionist reviews and approves your visit request.
                </AlertDescription>
              </Alert>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
                <div>
                  <span className="text-xs text-slate-500 block">Reference Code</span>
                  <span className="font-mono font-bold text-slate-900">{confirmation.visitorCode}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Visitor Name</span>
                  <span className="font-semibold text-slate-900">{confirmation.visitorName}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Company / Organization</span>
                  <span className="font-medium text-slate-800">{confirmation.company}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Person to Meet & Department</span>
                  <span className="font-medium text-slate-800">
                    {confirmation.personToMeet} ({confirmation.department})
                  </span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <Link
                  href={`/public/status?code=${encodeURIComponent(confirmation.visitorCode)}&token=${encodeURIComponent(confirmation.statusLookupToken)}`}
                  className="flex-1"
                >
                  <Button className="w-full bg-slate-900 hover:bg-slate-800 text-white">
                    View Approval Status & QR Pass
                    <ExternalLink className="ml-2 h-4 w-4" />
                  </Button>
                </Link>
                <Button
                  variant="outline"
                  onClick={() => {
                    setConfirmation(null);
                    setVerificationToken('');
                    setOtpVerifiedPhone('');
                    setOtpSent(false);
                    setOtpCode('');
                  }}
                >
                  Register Another Visitor
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6">
            <div className="space-y-1">
              <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50">
                Office Visitor Registration
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Complete your visit details and verify your Indian mobile number via SMS OTP to request entry to Identiqa Technologies.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Visitor Details Card */}
              <Card className="border-slate-200 dark:border-slate-800 shadow-xs">
                <CardHeader>
                  <CardTitle className="text-base">1. Visitor & Visit Information</CardTitle>
                  <CardDescription>
                    We collect only the details necessary for office access control and host notification.
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="fullName">Full Name *</Label>
                    <Input
                      id="fullName"
                      required
                      value={form.fullName}
                      onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                      placeholder="e.g. Ananya Deshmukh"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="company">Company / Organization *</Label>
                    <Input
                      id="company"
                      required
                      value={form.company}
                      onChange={(e) => setForm({ ...form, company: e.target.value })}
                      placeholder="e.g. Acme Systems Pvt. Ltd."
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="email">Email Address (Optional)</Label>
                    <Input
                      id="email"
                      type="email"
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      placeholder="visitor@company.com"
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
                    <Label htmlFor="personToMeet">Person to Meet (Host Name) *</Label>
                    <Input
                      id="personToMeet"
                      required
                      value={form.personToMeet}
                      onChange={(e) => setForm({ ...form, personToMeet: e.target.value })}
                      placeholder="Enter host name"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="department">Department *</Label>
                    <Input
                      id="department"
                      required
                      value={form.department}
                      onChange={(e) => setForm({ ...form, department: e.target.value })}
                      placeholder="e.g. Engineering, HR, Operations"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="expectedArrivalDate">Expected Arrival Date *</Label>
                    <Input
                      id="expectedArrivalDate"
                      type="date"
                      required
                      value={form.expectedArrivalDate}
                      onChange={(e) => setForm({ ...form, expectedArrivalDate: e.target.value })}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="expectedArrivalTime">Expected Arrival Time *</Label>
                    <Input
                      id="expectedArrivalTime"
                      type="time"
                      required
                      value={form.expectedArrivalTime}
                      onChange={(e) => setForm({ ...form, expectedArrivalTime: e.target.value })}
                    />
                  </div>

                  <div className="space-y-1.5 md:col-span-2">
                    <Label htmlFor="purposeOfVisit">Purpose of Visit *</Label>
                    <Textarea
                      id="purposeOfVisit"
                      required
                      rows={2}
                      value={form.purposeOfVisit}
                      onChange={(e) => setForm({ ...form, purposeOfVisit: e.target.value })}
                      placeholder="Briefly describe the purpose of your visit"
                    />
                  </div>

                  {/* Optional ID & Photo */}
                  <div className="space-y-1.5">
                    <Label htmlFor="idProofType">ID Proof Type (Optional)</Label>
                    <Select
                      value={form.idProofType || 'none'}
                      onValueChange={(v) => setForm({ ...form, idProofType: v === 'none' ? '' : v })}
                    >
                      <SelectTrigger id="idProofType">
                        <SelectValue placeholder="Optional identification" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Not provided</SelectItem>
                        <SelectItem value="Company ID">Company Employee ID</SelectItem>
                        <SelectItem value="Driving License">Driving License</SelectItem>
                        <SelectItem value="PAN / Govt ID">Government Photo ID (Last 4 digits)</SelectItem>
                        <SelectItem value="Passport">Passport</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="idProofNumber">ID Reference / Last 4 Digits (Optional)</Label>
                    <Input
                      id="idProofNumber"
                      value={form.idProofNumber}
                      onChange={(e) => setForm({ ...form, idProofNumber: e.target.value })}
                      placeholder="Masked automatically for privacy"
                      disabled={!form.idProofType}
                    />
                  </div>

                  <div className="space-y-2 md:col-span-2">
                    <Label>Visitor Photograph (Optional)</Label>
                    <div className="flex items-center gap-4">
                      <input
                        ref={photoInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handlePhotoSelect}
                        className="hidden"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => photoInputRef.current?.click()}
                      >
                        <Upload className="mr-2 h-4 w-4" />
                        {photoData ? 'Replace Photo' : 'Upload Photo'}
                      </Button>
                      {photoData && (
                        <div className="flex items-center gap-2">
                          <img
                            src={photoData}
                            alt="Visitor preview"
                            className="h-12 w-12 rounded-lg object-cover border"
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => setPhotoData('')}
                            aria-label="Remove photo"
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Step 2: Twilio Mobile OTP Verification */}
              <Card className="border-slate-200 dark:border-slate-800 shadow-xs">
                <CardHeader>
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <CardTitle className="text-base flex items-center gap-2">
                        <Smartphone className="h-4 w-4 text-indigo-600" />
                        2. Mobile OTP Verification (India +91)
                      </CardTitle>
                      <CardDescription>
                        Server-verified SMS OTP is required before submitting your registration.
                      </CardDescription>
                    </div>
                    {verificationToken && (
                      <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200">
                        <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                        Verified ({otpVerifiedPhone})
                      </Badge>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex flex-col sm:flex-row gap-3 items-end">
                    <div className="flex-1 w-full space-y-1.5">
                      <Label htmlFor="mobileNumber">Indian Mobile Number *</Label>
                      <Input
                        id="mobileNumber"
                        type="tel"
                        required
                        value={form.mobileNumber}
                        onChange={(e) => handleMobileChange(e.target.value)}
                        placeholder="+91 9876543210"
                        disabled={Boolean(verificationToken)}
                      />
                    </div>
                    <Button
                      type="button"
                      variant={otpSent ? 'outline' : 'default'}
                      onClick={handleSendOtp}
                      disabled={sendingOtp || cooldown > 0 || Boolean(verificationToken)}
                      className="sm:w-auto w-full"
                    >
                      {sendingOtp ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Sending...
                        </>
                      ) : cooldown > 0 ? (
                        `Resend in ${cooldown}s`
                      ) : otpSent ? (
                        'Resend OTP'
                      ) : (
                        'Send OTP'
                      )}
                    </Button>
                  </div>

                  {otpSent && !verificationToken && (
                    <div className="flex flex-col sm:flex-row gap-3 items-end rounded-xl border border-indigo-100 bg-indigo-50/40 p-4">
                      <div className="flex-1 w-full space-y-1.5">
                        <Label htmlFor="otpCode">Enter 6-Digit SMS OTP *</Label>
                        <Input
                          id="otpCode"
                          inputMode="numeric"
                          maxLength={8}
                          value={otpCode}
                          onChange={(e) => setOtpCode(e.target.value)}
                          placeholder="Enter OTP from SMS"
                        />
                      </div>
                      <Button
                        type="button"
                        onClick={handleVerifyOtp}
                        disabled={verifyingOtp || !otpCode.trim()}
                        className="bg-indigo-600 hover:bg-indigo-700 text-white sm:w-auto w-full"
                      >
                        {verifyingOtp ? (
                          <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Verifying...
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="mr-2 h-4 w-4" />
                            Verify OTP
                          </>
                        )}
                      </Button>
                    </div>
                  )}

                  {otpError && (
                    <Alert variant="destructive">
                      <AlertTriangle className="h-4 w-4" />
                      <AlertTitle>OTP Verification Notice</AlertTitle>
                      <AlertDescription>{otpError}</AlertDescription>
                    </Alert>
                  )}
                </CardContent>
              </Card>

              <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                <p className="text-xs text-slate-500">
                  By registering, you agree to Identiqa Technologies office security & visitor guidelines.
                </p>
                <Button
                  type="submit"
                  size="lg"
                  disabled={submitting || !verificationToken}
                  className="w-full sm:w-auto bg-slate-900 hover:bg-slate-800 text-white"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Submitting...
                    </>
                  ) : (
                    <>
                      Submit Registration
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </>
                  )}
                </Button>
              </div>
            </form>
          </div>
        )}
      </main>

      <IdentiqaFooter />
    </div>
  );
}
