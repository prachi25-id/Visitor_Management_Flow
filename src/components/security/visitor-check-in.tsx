'use client';

import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Search, CheckCircle, LogOut, AlertCircle, Car, Users, Shield, Clock } from 'lucide-react';
import { toast } from 'sonner';

const maskName = (name: string): string => {
  if (!name || name.length <= 1) return name;
  return name[0] + '*'.repeat(name.length - 1);
};

const maskPhone = (phone: string): string => {
  if (!phone) return '';
  if (phone.startsWith('+91') && phone.length === 13) return `+91******${phone.slice(-4)}`;
  if (phone.length < 7) return phone;
  return phone.substring(0, 3) + '****' + phone.substring(phone.length - 4);
};

interface VehicleInfo {
  licensePlate: string;
  vehicleModel: string;
  vehicleType: string;
}

interface VisitorInfo {
  id: number;
  name: string;
  phone: string;
  idCard?: string;
  visitObject: string;
  visitPurpose: string;
  visitDate: string;
  appointmentTime?: string;
  visitorType?: string;
  totalVisitors?: number;
  vehicleInfo?: VehicleInfo[];
  checkInTime?: string;
  company?: string;
  isLongTermVehicle?: boolean;
  licensePlate?: string;
  hostName?: string;
  hostDepartment?: string;
  visitorCode?: string;
  approvalNotes?: string;
  isOnSite?: boolean;
  checkinCount?: number;
}

interface VisitorCheckInProps {
  defaultMode?: 'checkin' | 'checkout';
}

export default function VisitorCheckIn({ defaultMode = 'checkin' }: VisitorCheckInProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [visitor, setVisitor] = useState<VisitorInfo | null>(null);
  const [searchResults, setSearchResults] = useState<VisitorInfo[]>([]);
  const [mode, setMode] = useState<'checkin' | 'checkout'>(defaultMode);
  const [checkOutNotes, setCheckOutNotes] = useState('');
  const [showPassDialog, setShowPassDialog] = useState(false);
  const [visitRecordData, setVisitRecordData] = useState<any>(null);

  const getPassBadge = (color: string) => {
    const config: Record<string, { label: string; className: string }> = {
      green: { label: 'Green Pass', className: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
      yellow: { label: 'Yellow Pass', className: 'bg-amber-100 text-amber-800 border-amber-300' },
      red: { label: 'Red Pass', className: 'bg-red-100 text-red-800 border-red-300' },
    };
    return config[color] || config.green;
  };

  const fetchWithTimeout = async (url: string, options?: RequestInit, timeoutMs = 30000) => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { ...options, signal: controller.signal });
    } finally {
      clearTimeout(timeoutId);
    }
  };

  const handleSearch = async () => {
    setIsLoading(true);
    setVisitor(null);
    setSearchResults([]);

    try {
      const url = searchQuery.trim()
        ? `/api/visitors/search?q=${encodeURIComponent(searchQuery)}&mode=${mode}`
        : `/api/visitors/search?mode=${mode}`;

      const response = await fetchWithTimeout(url);
      if (!response.ok) {
        toast.error('Search failed. Please try again.');
        return;
      }
      const data = await response.json();

      if (data.length > 0) {
        if (data.length === 1) {
          setVisitor(data[0]);
        } else {
          setSearchResults(data);
          toast.success(`Found ${data.length} visitors. Please select one.`);
        }
      } else {
        toast.error('No matching visitors found.');
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        toast.error('Search timed out. Please retry.');
      } else {
        toast.error('Network error. Please retry.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleCheckIn = async () => {
    if (!visitor) return;
    try {
      const response = await fetchWithTimeout('/api/visit-records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          visitorIdCard: visitor.idCard,
          visitorPhone: visitor.phone,
          appointmentId: visitor.id,
          isLongTermVehicle: visitor.isLongTermVehicle,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        setVisitRecordData(data);
        setShowPassDialog(true);
        setSearchQuery('');
        setVisitor(null);
        setSearchResults([]);
      } else {
        const err = await response.json();
        toast.error(err.error || 'Check-in failed.');
      }
    } catch {
      toast.error('Network error during check-in.');
    }
  };

  const handleCheckOut = async () => {
    if (!visitor) return;
    try {
      const response = await fetchWithTimeout('/api/visit-records/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          visitorIdCard: visitor.idCard,
          visitorPhone: visitor.phone,
          notes: checkOutNotes,
          visitRecordId: visitor.id,
        }),
      });

      if (response.ok) {
        toast.success('Visitor checked out successfully.');
        setSearchQuery('');
        setVisitor(null);
        setSearchResults([]);
        setCheckOutNotes('');
      } else {
        const err = await response.json();
        toast.error(err.error || 'Check-out failed.');
      }
    } catch {
      toast.error('Network error during check-out.');
    }
  };

  const formatDateTime = (dateStr?: string, timeStr?: string) => {
    if (!dateStr) return '-';
    const datePart = dateStr.length >= 10 ? dateStr.substring(0, 10) : dateStr;
    return timeStr ? `${datePart} ${timeStr}` : datePart;
  };

  const formatTime = (timestamp?: string) => {
    if (!timestamp) return '-';
    return new Date(timestamp).toLocaleString('en-IN');
  };

  return (
    <div className="space-y-6">
      {!defaultMode && (
        <div className="flex gap-2">
          <Button variant={mode === 'checkin' ? 'default' : 'outline'} onClick={() => setMode('checkin')} className="flex-1">
            <CheckCircle className="mr-2 h-4 w-4" />
            Check-In
          </Button>
          <Button variant={mode === 'checkout' ? 'default' : 'outline'} onClick={() => setMode('checkout')} className="flex-1">
            <LogOut className="mr-2 h-4 w-4" />
            Check-Out
          </Button>
        </div>
      )}

      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by reference code, visitor name, or mobile number"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
            className="pl-9 h-11"
          />
        </div>
        <Button onClick={handleSearch} disabled={isLoading} className="h-11">
          {isLoading ? 'Searching...' : 'Search'}
        </Button>
      </div>

      {searchResults.length > 0 && !visitor && (
        <Card>
          <CardHeader>
            <CardTitle>Search Results</CardTitle>
            <CardDescription>Select a visitor record to continue</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {searchResults.map((result) => (
              <Button
                key={result.id}
                variant="outline"
                className="w-full justify-start text-left h-auto py-3"
                onClick={() => setVisitor(result)}
              >
                <div className="flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {result.visitorCode && (
                      <span className="font-mono text-xs font-bold bg-blue-100 text-blue-700 px-2 py-0.5 rounded">
                        {result.visitorCode}
                      </span>
                    )}
                    <span className="font-semibold">
                      {result.isLongTermVehicle ? result.name : maskName(result.name)}
                    </span>
                    <Badge variant="secondary">{result.company || result.visitObject}</Badge>
                  </div>
                  <div className="flex flex-wrap gap-x-4 text-xs text-slate-600">
                    <span className="flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {formatDateTime(result.visitDate, result.appointmentTime)}
                    </span>
                    {mode === 'checkout' && result.checkInTime && (
                      <span className="text-emerald-700 font-medium">
                        Checked in: {formatTime(result.checkInTime)}
                      </span>
                    )}
                    {result.phone && <span>{maskPhone(result.phone)}</span>}
                    <span>{result.visitPurpose}</span>
                  </div>
                </div>
              </Button>
            ))}
          </CardContent>
        </Card>
      )}

      {visitor && (
        <Card>
          <CardHeader>
            <CardTitle>Visitor Summary</CardTitle>
            <CardDescription>
              {mode === 'checkin' ? 'Verify visitor details before confirming check-in.' : 'Confirm details before check-out.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 rounded-lg border bg-muted/40 p-4 sm:grid-cols-2 text-sm">
              {visitor.visitorCode && (
                <div>
                  <span className="text-slate-500">Reference Code: </span>
                  <span className="font-mono font-bold text-blue-700">{visitor.visitorCode}</span>
                </div>
              )}
              <div>
                <span className="text-slate-500">Name: </span>
                <span className="font-semibold">{visitor.isLongTermVehicle ? visitor.name : maskName(visitor.name)}</span>
              </div>
              <div>
                <span className="text-slate-500">Phone: </span>
                <span className="font-semibold">{maskPhone(visitor.phone)}</span>
              </div>
              <div>
                <span className="text-slate-500">Host: </span>
                <span className="font-semibold">{visitor.hostName || visitor.visitObject}</span>
              </div>
              <div>
                <span className="text-slate-500">Purpose: </span>
                <span className="font-semibold">{visitor.visitPurpose}</span>
              </div>
              <div>
                <span className="text-slate-500">Scheduled: </span>
                <span className="font-semibold">{formatDateTime(visitor.visitDate, visitor.appointmentTime)}</span>
              </div>
              {visitor.company && (
                <div className="sm:col-span-2">
                  <span className="text-slate-500">Company: </span>
                  <span className="font-semibold">{visitor.company}</span>
                </div>
              )}
              {visitor.approvalNotes && (
                <div className="sm:col-span-2 rounded bg-blue-50 border border-blue-200 p-2.5 text-xs text-blue-900">
                  <strong>Approval Notes:</strong> {visitor.approvalNotes}
                </div>
              )}
            </div>

            {mode === 'checkout' && (
              <div className="space-y-1.5">
                <Label htmlFor="checkOutNotes">Check-Out Notes (Optional)</Label>
                <Textarea
                  id="checkOutNotes"
                  value={checkOutNotes}
                  onChange={(e) => setCheckOutNotes(e.target.value)}
                  placeholder="Optional departure notes"
                  rows={2}
                />
              </div>
            )}

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setVisitor(null)}>
                Cancel
              </Button>
              {mode === 'checkin' ? (
                <Button onClick={handleCheckIn} className="bg-emerald-600 hover:bg-emerald-700 text-white">
                  <CheckCircle className="mr-2 h-4 w-4" />
                  Confirm Check-In
                </Button>
              ) : (
                <Button onClick={handleCheckOut} className="bg-amber-600 hover:bg-amber-700 text-white">
                  <LogOut className="mr-2 h-4 w-4" />
                  Confirm Check-Out
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {!visitor && !isLoading && searchResults.length === 0 && (
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <AlertCircle className="h-4 w-4" />
              <span>Click &quot;Search&quot; to find approved visitors ready for {mode === 'checkin' ? 'check-in' : 'check-out'}.</span>
            </div>
          </CardContent>
        </Card>
      )}

      {showPassDialog && visitRecordData && (
        <Dialog open={showPassDialog} onOpenChange={setShowPassDialog}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Shield className="h-5 w-5 text-emerald-600" />
                Check-In Recorded
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className={`rounded-xl border-2 p-5 text-center ${getPassBadge(visitRecordData.passColor).className}`}>
                <p className="text-xl font-bold">{getPassBadge(visitRecordData.passColor).label}</p>
                <p className="text-sm font-mono mt-1">Pass #: {visitRecordData.passNumber}</p>
              </div>

              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-lg bg-blue-50 border p-3">
                  <Users className="h-4 w-4 text-blue-600 mx-auto mb-1" />
                  <p className="text-xl font-bold text-blue-700">{visitRecordData.totalVisitors || 1}</p>
                  <p className="text-xs text-blue-600">Visitors</p>
                </div>
                <div className="rounded-lg bg-amber-50 border p-3">
                  <Car className="h-4 w-4 text-amber-600 mx-auto mb-1" />
                  <p className="text-xl font-bold text-amber-700">{visitRecordData.vehicleInfo?.length || 0}</p>
                  <p className="text-xs text-amber-600">Vehicles</p>
                </div>
                <div className="rounded-lg bg-slate-50 border p-3">
                  <Users className="h-4 w-4 text-slate-600 mx-auto mb-1" />
                  <p className="text-xl font-bold text-slate-700">{Math.max(0, (visitRecordData.totalVisitors || 1) - 1)}</p>
                  <p className="text-xs text-slate-600">Guests</p>
                </div>
              </div>

              <div className="flex justify-end">
                <Button variant="outline" onClick={() => setShowPassDialog(false)}>
                  Close
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
