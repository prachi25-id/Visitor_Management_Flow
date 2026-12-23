'use client';

import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  QrCode,
  Copy,
  Check,
  ExternalLink,
  RefreshCw,
  Save,
  Edit2,
  Eye,
  EyeOff,
  RotateCcw,
  Globe,
  Download,
  WifiOff,
} from 'lucide-react';
import { toast } from 'sonner';
import QRCode from 'qrcode';

function isLocalhostHost(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr);
    return parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1' || parsed.hostname === '::1';
  } catch {
    return false;
  }
}

export default function RegistrationQrPage() {
  const [configuredUrl, setConfiguredUrl] = useState('https://iq_vms.com/public/appointment');
  const [tunnelUrl, setTunnelUrl] = useState<string | null>(null);
  const [publicUrl, setPublicUrl] = useState('https://iq_vms.com/public/appointment');
  const [qrCodeUrl, setQrCodeUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [tempUrl, setTempUrl] = useState('https://iq_vms.com/public/appointment');

  const generateQRCode = useCallback(async (url: string) => {
    try {
      setIsGenerating(true);
      const qrDataUrl = await QRCode.toDataURL(url, {
        width: 340,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: {
          dark: '#0f172a',
          light: '#ffffff',
        },
      });
      setQrCodeUrl(qrDataUrl);
    } catch (error) {
      console.error('Failed to generate QR code:', error);
      toast.error('Failed to generate QR code.');
    } finally {
      setIsGenerating(false);
    }
  }, []);

  const loadRegistrationUrl = useCallback(
    async (mode: 'default' | 'configured' | 'tunnel' = 'default') => {
      let resolvedConfigured = 'https://iq_vms.com/public/appointment';
      let resolvedTunnel: string | null = null;

      try {
        const res = await fetch('/api/admin/qrcode-url', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (typeof data?.configuredUrl === 'string' && data.configuredUrl) {
            resolvedConfigured = data.configuredUrl;
          } else if (typeof data?.registrationUrl === 'string' && data.registrationUrl) {
            resolvedConfigured = data.registrationUrl;
          }
          if (typeof data?.tunnelUrl === 'string' && data.tunnelUrl) {
            resolvedTunnel = data.tunnelUrl;
          }
        }
      } catch {
        // fallback to default configured URL
      }

      const customUrl = localStorage.getItem('identiqaCustomRegistrationUrl');
      let finalUrl = resolvedConfigured;

      if (mode === 'tunnel' && resolvedTunnel) {
        finalUrl = resolvedTunnel;
        localStorage.setItem('identiqaCustomRegistrationUrl', resolvedTunnel);
      } else if (mode === 'configured') {
        finalUrl = resolvedConfigured;
        localStorage.setItem('identiqaCustomRegistrationUrl', resolvedConfigured);
      } else if (customUrl && !isLocalhostHost(customUrl) && !customUrl.includes('.trycloudflare.com')) {
        finalUrl = customUrl;
      } else {
        finalUrl = resolvedConfigured;
        localStorage.setItem('identiqaCustomRegistrationUrl', resolvedConfigured);
      }

      setConfiguredUrl(resolvedConfigured);
      setTunnelUrl(resolvedTunnel);
      setPublicUrl(finalUrl);
      setTempUrl(finalUrl);
      await generateQRCode(finalUrl);
    },
    [generateQRCode]
  );

  useEffect(() => {
    loadRegistrationUrl('default');
  }, [loadRegistrationUrl]);

  const handleSaveUrl = () => {
    if (!tempUrl.trim()) {
      toast.error('Registration URL is required.');
      return;
    }

    try {
      new URL(tempUrl);
    } catch {
      toast.error('Please enter a valid URL (including http:// or https://).');
      return;
    }

    const normalized = tempUrl.trim();
    localStorage.setItem('identiqaCustomRegistrationUrl', normalized);
    setPublicUrl(normalized);
    generateQRCode(normalized);
    setIsEditing(false);
    toast.success('Registration URL updated.');
  };

  const handleCancelEdit = () => {
    setTempUrl(publicUrl);
    setIsEditing(false);
  };

  const copyToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      toast.success('Registration link copied.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Failed to copy link.');
    }
  };

  const downloadQRCode = () => {
    if (!qrCodeUrl) return;
    const link = document.createElement('a');
    link.download = 'identiqa-visitor-registration-qr.png';
    link.href = qrCodeUrl;
    link.click();
    toast.success('Registration QR downloaded.');
  };

  const usingTunnel = tunnelUrl && publicUrl === tunnelUrl;

  return (
    <div className="container mx-auto max-w-4xl px-4 py-8">
      <div className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100">
            Identiqa Visitor Registration QR
          </h1>
          <p className="mt-2 text-slate-600 dark:text-slate-400">
            Visitors scan this QR using their own mobile internet or any Wi-Fi to open the registration form, verify OTP, and appear in Reception Desk.
          </p>
        </div>
        <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 self-start sm:self-center">
          <WifiOff className="mr-1.5 h-3.5 w-3.5" />
          No Same-Wi-Fi Dependency
        </Badge>
      </div>

      <div className="grid gap-8 md:grid-cols-2">
        <Card className="border-slate-200 dark:border-slate-800">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <QrCode className="h-5 w-5 text-blue-600" />
              Registration Form Link
            </CardTitle>
            <CardDescription>
              Configured URL for visitors to open `/public/appointment` on their own internet connection.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="public-url">Public Registration URL</Label>
                {!isEditing ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setIsEditing(true)}
                    className="h-7 text-xs"
                  >
                    <Edit2 className="h-3 w-3 mr-1" />
                    Edit
                  </Button>
                ) : (
                  <Badge variant="outline" className="text-xs">
                    <Eye className="h-3 w-3 mr-1" />
                    Editing
                  </Badge>
                )}
              </div>

              {!isEditing ? (
                <div className="flex gap-2">
                  <Input
                    id="public-url"
                    value={publicUrl}
                    readOnly
                    className="flex-1 font-mono text-xs sm:text-sm"
                  />
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={copyToClipboard}
                    title="Copy URL"
                  >
                    {copied ? (
                      <Check className="h-4 w-4 text-green-600" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              ) : (
                <div className="space-y-2">
                  <Input
                    id="public-url-edit"
                    value={tempUrl}
                    onChange={(e) => setTempUrl(e.target.value)}
                    placeholder="https://iq_vms.com/public/appointment"
                    className="flex-1 font-mono text-sm"
                  />
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleCancelEdit}
                      className="flex-1"
                    >
                      <EyeOff className="h-4 w-4 mr-1" />
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      onClick={handleSaveUrl}
                      className="flex-1"
                    >
                      <Save className="h-4 w-4 mr-1" />
                      Save
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {tunnelUrl && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3 text-xs space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <Globe className="h-3.5 w-3.5 text-emerald-600" />
                    {usingTunnel ? 'Currently using Live Public Tunnel' : 'Live Public Tunnel Ready (Mobile Data Testing)'}
                  </span>
                </div>
                <p className="text-slate-500 break-all">
                  {usingTunnel
                    ? `Active tunnel: ${tunnelUrl}. Click "Use Custom Domain" to switch back to ${configuredUrl}.`
                    : `If your custom domain DNS is not pointed to this server yet, switch temporarily to ${tunnelUrl} so any mobile data phone opens the form immediately.`}
                </p>
                <div className="flex gap-2">
                  {!usingTunnel ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs"
                      onClick={() => loadRegistrationUrl('tunnel')}
                    >
                      <Globe className="mr-1.5 h-3 w-3" />
                      Use Live Public Tunnel
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs"
                      onClick={() => loadRegistrationUrl('configured')}
                    >
                      <RotateCcw className="mr-1.5 h-3 w-3" />
                      Use {configuredUrl.replace(/^https?:\/\//, '')}
                    </Button>
                  )}
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => {
                  generateQRCode(publicUrl);
                  toast.success('Registration QR refreshed.');
                }}
                disabled={isGenerating}
              >
                <RefreshCw className={`mr-2 h-4 w-4 ${isGenerating ? 'animate-spin' : ''}`} />
                Refresh QR
              </Button>
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => window.open(publicUrl, '_blank')}
              >
                <ExternalLink className="mr-2 h-4 w-4" />
                Open Form
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 dark:border-slate-800">
          <CardHeader>
            <CardTitle>Visitor Entry QR Poster</CardTitle>
            <CardDescription>
              Scan to open form → Verify Twilio OTP → Request appears in Reception Desk
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-center">
            <div className="relative rounded-2xl bg-white p-6 shadow-lg border border-slate-100">
              {isGenerating ? (
                <div className="flex h-64 w-64 items-center justify-center">
                  <RefreshCw className="h-8 w-8 animate-spin text-slate-400" />
                </div>
              ) : qrCodeUrl ? (
                <img
                  src={qrCodeUrl}
                  alt="Visitor Registration QR Code"
                  className="h-64 w-64 object-contain"
                />
              ) : (
                <div className="flex h-64 w-64 items-center justify-center text-slate-400">
                  Generating QR code...
                </div>
              )}
            </div>
            <p className="mt-4 text-center text-sm text-slate-500">
              Display at Identiqa Technologies reception — works on visitors&apos; own mobile data or Wi-Fi
            </p>
            <Button
              className="mt-4"
              onClick={downloadQRCode}
              disabled={!qrCodeUrl}
            >
              <Download className="mr-2 h-4 w-4" />
              Download QR Code
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
