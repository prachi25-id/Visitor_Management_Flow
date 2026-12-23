'use client';

import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  ScanLine,
  Camera,
  CameraOff,
  Upload,
  CheckCircle2,
  XCircle,
  ShieldAlert,
  UserCheck,
  Building2,
  Clock,
  LogIn,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';

interface VerifiedSummary {
  appointmentId: number;
  visitorCode: string;
  fullName: string;
  company?: string;
  department?: string;
  personToMeet: string;
  purposeOfVisit: string;
  visitDate: string;
  visitTime: string;
  photoData?: string | null;
  passCode: string;
  validFrom: string;
  expiresAt: string;
  status: string;
}

export default function SecurityScannerPage() {
  const [qrInput, setQrInput] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [result, setResult] = useState<{
    valid: boolean;
    checkedIn?: boolean;
    error?: string;
    errorCode?: string;
    message?: string;
    visitorSummary?: VerifiedSummary;
  } | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const stopCamera = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const verifyPass = async (payload: string, action: 'inspect' | 'checkin' = 'inspect') => {
    if (!payload.trim()) return;
    setVerifying(true);
    try {
      const res = await fetch('/api/qr-pass/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ qrData: payload.trim(), action }),
      });
      const data = await res.json();
      setResult(data);
      if (res.ok && data.valid) {
        toast.success(data.message || 'QR pass verified.');
      } else {
        toast.error(data.error || 'Invalid or rejected QR pass.');
      }
    } catch {
      toast.error('Network error while verifying QR pass.');
    } finally {
      setVerifying(false);
    }
  };

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);

      setTimeout(() => {
        if (!videoRef.current) return;
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});

        const scanFrame = () => {
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (!video || !canvas || !streamRef.current) return;

          if (video.readyState === video.HAVE_ENOUGH_DATA) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const code = jsQR(imgData.data, imgData.width, imgData.height);
              if (code?.data) {
                setQrInput(code.data);
                stopCamera();
                verifyPass(code.data, 'inspect');
                return;
              }
            }
          }
          rafRef.current = requestAnimationFrame(scanFrame);
        };
        rafRef.current = requestAnimationFrame(scanFrame);
      }, 150);
    } catch {
      toast.error('Camera access denied or unavailable. Use image upload or manual token input.');
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imgData.data, imgData.width, imgData.height);
        if (decoded?.data) {
          setQrInput(decoded.data);
          verifyPass(decoded.data, 'inspect');
        } else {
          toast.error('No QR code detected in the uploaded image.');
        }
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50 flex items-center gap-2">
          <ScanLine className="h-6 w-6 text-emerald-600" />
          Security Gate QR Pass Scanner
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Scan visitor QR passes via webcam, image upload, or manual pass token entry to verify & check in.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Scanner Panel */}
        <Card className="border-slate-200 dark:border-slate-800">
          <CardHeader>
            <CardTitle className="text-base">Scan or Enter QR Pass</CardTitle>
            <CardDescription>
              Passes are validated server-side against cryptographic hashes and approval status.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {!cameraActive ? (
                <Button type="button" onClick={startCamera} className="bg-emerald-600 hover:bg-emerald-700 text-white">
                  <Camera className="mr-2 h-4 w-4" />
                  Start Camera Scan
                </Button>
              ) : (
                <Button type="button" variant="destructive" onClick={stopCamera}>
                  <CameraOff className="mr-2 h-4 w-4" />
                  Stop Camera
                </Button>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="hidden"
              />
              <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()}>
                <Upload className="mr-2 h-4 w-4" />
                Upload QR Image
              </Button>
            </div>

            {cameraActive && (
              <div className="relative rounded-xl overflow-hidden border bg-black aspect-video">
                <video ref={videoRef} className="w-full h-full object-cover" muted playsInline />
                <canvas ref={canvasRef} className="hidden" />
              </div>
            )}

            <div className="space-y-2 pt-2 border-t">
              <Label htmlFor="qrTokenInput">Manual QR Payload / Pass Token</Label>
              <div className="flex gap-2">
                <Input
                  id="qrTokenInput"
                  value={qrInput}
                  onChange={(e) => setQrInput(e.target.value)}
                  placeholder="Paste IDQPASS:... payload or token"
                  className="font-mono text-xs"
                />
                <Button
                  type="button"
                  onClick={() => verifyPass(qrInput, 'inspect')}
                  disabled={verifying || !qrInput.trim()}
                >
                  {verifying ? 'Checking...' : 'Verify'}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Verification Result Panel */}
        <Card className="border-slate-200 dark:border-slate-800">
          <CardHeader>
            <CardTitle className="text-base">Verification Result</CardTitle>
            <CardDescription>Identiqa Technologies Security Gate Verification</CardDescription>
          </CardHeader>
          <CardContent>
            {!result ? (
              <div className="py-12 text-center text-sm text-slate-400">
                Scan a visitor QR pass or paste a token to inspect validity.
              </div>
            ) : !result.valid ? (
              <Alert variant="destructive">
                <XCircle className="h-4 w-4" />
                <AlertTitle>Pass Rejected ({result.errorCode || 'INVALID'})</AlertTitle>
                <AlertDescription>{result.error || 'This QR pass cannot be used for entry.'}</AlertDescription>
              </Alert>
            ) : result.visitorSummary ? (
              <div className="space-y-4">
                <Alert className="border-emerald-200 bg-emerald-50 text-emerald-950">
                  <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                  <AlertTitle>
                    {result.checkedIn ? 'Visitor Checked In' : 'Approved Visitor Pass Verified'}
                  </AlertTitle>
                  <AlertDescription>{result.message}</AlertDescription>
                </Alert>

                <div className="rounded-xl border border-slate-200 p-4 space-y-3 bg-slate-50/70">
                  <div className="flex items-center gap-3">
                    {result.visitorSummary.photoData ? (
                      <img
                        src={result.visitorSummary.photoData}
                        alt={result.visitorSummary.fullName}
                        className="h-12 w-12 rounded-xl object-cover border"
                      />
                    ) : (
                      <div className="h-12 w-12 rounded-xl bg-slate-200 flex items-center justify-center font-bold text-slate-700">
                        {result.visitorSummary.fullName.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <p className="font-bold text-slate-900">{result.visitorSummary.fullName}</p>
                      <p className="text-xs text-slate-600 flex items-center gap-1">
                        <Building2 className="h-3.5 w-3.5" />
                        {result.visitorSummary.company || 'Guest'}
                      </p>
                    </div>
                    <Badge className="ml-auto bg-emerald-100 text-emerald-800 border-emerald-200">
                      {result.visitorSummary.passCode}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t">
                    <div>
                      <span className="text-slate-400 block">Host</span>
                      <span className="font-semibold flex items-center gap-1">
                        <UserCheck className="h-3.5 w-3.5" />
                        {result.visitorSummary.personToMeet}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Department</span>
                      <span className="font-semibold">{result.visitorSummary.department || 'General'}</span>
                    </div>
                    <div className="col-span-2">
                      <span className="text-slate-400 block">Valid Until</span>
                      <span className="font-semibold flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {new Date(result.visitorSummary.expiresAt).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                </div>

                {!result.checkedIn && (
                  <Button
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white"
                    onClick={() => verifyPass(qrInput, 'checkin')}
                    disabled={verifying}
                  >
                    <LogIn className="mr-2 h-4 w-4" />
                    Confirm Gate Check-In
                  </Button>
                )}
              </div>
            ) : (
              <Alert variant="destructive">
                <ShieldAlert className="h-4 w-4" />
                <AlertTitle>Unexpected Response</AlertTitle>
                <AlertDescription>Please rescan the pass.</AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
