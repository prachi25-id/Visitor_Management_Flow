'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Clock,
  Search,
  RefreshCw,
  QrCode,
  Building2,
  UserCheck,
  Phone,
  Calendar,
  FileCheck2,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { toast } from 'sonner';
import { VisitorPassCard, type VisitorPassCardData } from '@/components/visitor/visitor-pass-card';

interface VisitorRequest {
  id: number;
  visitorCode: string;
  visitorName: string;
  visitorPhone: string;
  visitorEmail?: string | null;
  company?: string | null;
  department?: string | null;
  visitObject: string;
  visitPurpose: string;
  appointmentDate: string;
  appointmentTime: string;
  status: string;
  phoneVerified?: boolean;
  visitorPhoto?: string | null;
  idProofType?: string | null;
  rejectionReason?: string | null;
  deptApprovalNotes?: string | null;
  deptApproverName?: string | null;
  deptApprovalTime?: string | null;
  createdAt: string;
  qrPass?: {
    id: number;
    passCode: string;
    status: string;
    issuedAt: string;
    validFrom: string;
    expiresAt: string;
  } | null;
}

const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  PENDING_APPROVAL: { label: 'Pending Approval', className: 'bg-amber-100 text-amber-800 border-amber-200' },
  pending: { label: 'Pending Approval', className: 'bg-amber-100 text-amber-800 border-amber-200' },
  APPROVED: { label: 'Approved', className: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  scheduled: { label: 'Approved', className: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  CHECKED_IN: { label: 'Checked In', className: 'bg-blue-100 text-blue-800 border-blue-200' },
  checked_in: { label: 'Checked In', className: 'bg-blue-100 text-blue-800 border-blue-200' },
  CHECKED_OUT: { label: 'Completed', className: 'bg-slate-100 text-slate-700 border-slate-200' },
  checked_out: { label: 'Completed', className: 'bg-slate-100 text-slate-700 border-slate-200' },
  REJECTED: { label: 'Rejected', className: 'bg-red-100 text-red-800 border-red-200' },
  rejected: { label: 'Rejected', className: 'bg-red-100 text-red-800 border-red-200' },
};

export default function ReceptionistDashboardPage() {
  const [activeTab, setActiveTab] = useState<'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED'>('PENDING_APPROVAL');
  const [requests, setRequests] = useState<VisitorRequest[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [reviewDialog, setReviewDialog] = useState<{
    open: boolean;
    action: 'approve' | 'reject';
    item: VisitorRequest | null;
    notes: string;
    submitting: boolean;
  }>({ open: false, action: 'approve', item: null, notes: '', submitting: false });

  const [passModal, setPassModal] = useState<{ open: boolean; data: VisitorPassCardData | null }>({
    open: false,
    data: null,
  });

  const loadRequests = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ status: activeTab });
      if (search.trim()) params.set('q', search.trim());
      const res = await fetch(`/api/appointments/pending?${params.toString()}`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setRequests(Array.isArray(data) ? data : []);
      } else {
        toast.error('Unable to load visitor requests.');
      }
    } catch {
      toast.error('Network error while loading requests.');
    } finally {
      setLoading(false);
    }
  }, [activeTab, search]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const openActionModal = (action: 'approve' | 'reject', item: VisitorRequest) => {
    setReviewDialog({ open: true, action, item, notes: '', submitting: false });
  };

  const handleConfirmAction = async () => {
    if (!reviewDialog.item) return;
    if (reviewDialog.action === 'reject' && !reviewDialog.notes.trim()) {
      toast.error('Please provide a rejection reason.');
      return;
    }

    setReviewDialog((prev) => ({ ...prev, submitting: true }));
    try {
      const endpoint =
        reviewDialog.action === 'approve' ? '/api/appointments/approve' : '/api/appointments/reject';
      const payload =
        reviewDialog.action === 'approve'
          ? { appointmentId: reviewDialog.item.id, approvalNotes: reviewDialog.notes.trim() }
          : { appointmentId: reviewDialog.item.id, rejectReason: reviewDialog.notes.trim() };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok) {
        toast.error(data.error || 'Operation failed.');
        setReviewDialog((prev) => ({ ...prev, submitting: false }));
        return;
      }

      toast.success(
        reviewDialog.action === 'approve'
          ? 'Visitor approved and QR pass generated.'
          : 'Visitor request rejected.'
      );

      const approvedItem = reviewDialog.item;
      setReviewDialog({ open: false, action: 'approve', item: null, notes: '', submitting: false });

      if (reviewDialog.action === 'approve' && data.qrPass) {
        setPassModal({
          open: true,
          data: {
            passCode: data.qrPass.passCode,
            status: data.qrPass.status,
            issuedAt: data.qrPass.issuedAt,
            validFrom: data.qrPass.validFrom,
            expiresAt: data.qrPass.expiresAt,
            qrDataUrl: data.qrPass.qrDataUrl,
            visitor: {
              visitorCode: approvedItem.visitorCode,
              fullName: approvedItem.visitorName,
              company: approvedItem.company,
              department: approvedItem.department,
              personToMeet: approvedItem.visitObject,
              purposeOfVisit: approvedItem.visitPurpose,
              visitDate: approvedItem.appointmentDate,
              visitTime: approvedItem.appointmentTime,
              photoData: approvedItem.visitorPhoto,
            },
          },
        });
      }

      loadRequests();
    } catch {
      toast.error('Network error while submitting decision.');
      setReviewDialog((prev) => ({ ...prev, submitting: false }));
    }
  };

  const handleViewPass = async (appointmentId: number) => {
    try {
      const res = await fetch(`/api/qr-pass/${appointmentId}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'QR pass not available.');
        return;
      }
      setPassModal({ open: true, data });
    } catch {
      toast.error('Failed to load QR pass.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50 flex items-center gap-2">
            <FileCheck2 className="h-6 w-6 text-indigo-600" />
            Receptionist Approval Desk
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Review OTP-verified visitor registrations, approve entry to generate QR passes, or reject with reason.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadRequests} disabled={loading}>
          <RefreshCw className={`mr-2 h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {/* Filters & Tabs */}
      <Card className="border-slate-200 dark:border-slate-800">
        <CardHeader className="pb-3">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as typeof activeTab)}>
              <TabsList>
                <TabsTrigger value="PENDING_APPROVAL">
                  <Clock className="mr-1.5 h-3.5 w-3.5" />
                  Pending Requests
                </TabsTrigger>
                <TabsTrigger value="APPROVED">
                  <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                  Approved History
                </TabsTrigger>
                <TabsTrigger value="REJECTED">
                  <XCircle className="mr-1.5 h-3.5 w-3.5" />
                  Rejected History
                </TabsTrigger>
              </TabsList>
            </Tabs>

            <div className="relative w-full md:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, company, phone, host..."
                className="pl-9 h-9"
              />
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {loading ? (
            <div className="py-12 text-center text-sm text-slate-500">Loading visitor requests...</div>
          ) : requests.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No visitor requests in this view
              </p>
              <p className="text-xs text-slate-500">
                {activeTab === 'PENDING_APPROVAL'
                  ? 'New OTP-verified visitor registrations will appear here for approval.'
                  : 'Adjust your search filter or switch tabs to view other records.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {requests.map((item) => {
                const badge = STATUS_BADGE[item.status] || {
                  label: item.status,
                  className: 'bg-slate-100 text-slate-700',
                };
                const isPending = item.status === 'PENDING_APPROVAL' || item.status === 'pending';

                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
                  >
                    <div className="flex items-start gap-4 min-w-0">
                      {item.visitorPhoto ? (
                        <img
                          src={item.visitorPhoto}
                          alt={item.visitorName}
                          className="h-12 w-12 rounded-xl object-cover border shrink-0"
                        />
                      ) : (
                        <div className="h-12 w-12 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center font-bold text-slate-700 dark:text-slate-200 shrink-0">
                          {item.visitorName.charAt(0).toUpperCase()}
                        </div>
                      )}

                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold text-slate-900 dark:text-slate-100">
                            {item.visitorName}
                          </h3>
                          <Badge className={badge.className}>{badge.label}</Badge>
                          {item.phoneVerified && (
                            <Badge variant="outline" className="text-emerald-700 border-emerald-200 bg-emerald-50/50 text-[10px]">
                              <ShieldCheck className="mr-1 h-3 w-3" />
                              OTP Verified
                            </Badge>
                          )}
                          {item.visitorCode && (
                            <span className="text-xs font-mono text-slate-500">{item.visitorCode}</span>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                          <span className="flex items-center gap-1">
                            <Building2 className="h-3.5 w-3.5 text-slate-400" />
                            {item.company || 'Guest'}
                          </span>
                          <span className="flex items-center gap-1">
                            <Phone className="h-3.5 w-3.5 text-slate-400" />
                            {item.visitorPhone}
                          </span>
                          <span className="flex items-center gap-1">
                            <UserCheck className="h-3.5 w-3.5 text-slate-400" />
                            Host: {item.visitObject} ({item.department || 'General'})
                          </span>
                          <span className="flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5 text-slate-400" />
                            {new Date(item.appointmentDate).toLocaleDateString('en-IN')} · {item.appointmentTime}
                          </span>
                        </div>

                        <p className="text-xs text-slate-700 dark:text-slate-300">
                          <span className="font-medium">Purpose:</span> {item.visitPurpose}
                        </p>

                        {(item.rejectionReason || item.deptApprovalNotes) && (
                          <p className="text-xs text-slate-500">
                            <span className="font-medium">
                              {item.status === 'REJECTED' || item.status === 'rejected' ? 'Rejection Reason:' : 'Notes:'}
                            </span>{' '}
                            {item.rejectionReason || item.deptApprovalNotes}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {isPending ? (
                        <>
                          <Button
                            size="sm"
                            onClick={() => openActionModal('approve', item)}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white"
                          >
                            <CheckCircle2 className="mr-1.5 h-4 w-4" />
                            Approve & Issue QR
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => openActionModal('reject', item)}
                          >
                            <XCircle className="mr-1.5 h-4 w-4" />
                            Reject
                          </Button>
                        </>
                      ) : item.qrPass ? (
                        <Button size="sm" variant="outline" onClick={() => handleViewPass(item.id)}>
                          <QrCode className="mr-1.5 h-4 w-4" />
                          View / Print QR Pass
                        </Button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Approve / Reject Confirmation Dialog */}
      <Dialog
        open={reviewDialog.open}
        onOpenChange={(open) => !open && setReviewDialog((prev) => ({ ...prev, open: false }))}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {reviewDialog.action === 'approve' ? 'Approve Visitor & Generate QR Pass' : 'Reject Visitor Request'}
            </DialogTitle>
            <DialogDescription>
              {reviewDialog.action === 'approve'
                ? `Approve ${reviewDialog.item?.visitorName} to meet ${reviewDialog.item?.visitObject}. A single-use cryptographic QR pass will be generated immediately.`
                : `Reject ${reviewDialog.item?.visitorName}'s visit request. No QR pass will be issued.`}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 py-2">
            <Label htmlFor="reviewNotes">
              {reviewDialog.action === 'approve' ? 'Approval Notes (Optional)' : 'Rejection Reason *'}
            </Label>
            <Textarea
              id="reviewNotes"
              rows={3}
              value={reviewDialog.notes}
              onChange={(e) => setReviewDialog((prev) => ({ ...prev, notes: e.target.value }))}
              placeholder={
                reviewDialog.action === 'approve'
                  ? 'Optional reception instructions...'
                  : 'Enter clear reason for rejection...'
              }
            />
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setReviewDialog((prev) => ({ ...prev, open: false }))}
              disabled={reviewDialog.submitting}
            >
              Cancel
            </Button>
            <Button
              variant={reviewDialog.action === 'reject' ? 'destructive' : 'default'}
              onClick={handleConfirmAction}
              disabled={reviewDialog.submitting}
            >
              {reviewDialog.submitting
                ? 'Processing...'
                : reviewDialog.action === 'approve'
                  ? 'Confirm Approval'
                  : 'Confirm Rejection'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* QR Pass Modal */}
      <Dialog open={passModal.open} onOpenChange={(open) => setPassModal((prev) => ({ ...prev, open }))}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader className="print:hidden">
            <DialogTitle>Identiqa Visitor QR Pass</DialogTitle>
            <DialogDescription>
              Share or print this pass for gate verification by Security.
            </DialogDescription>
          </DialogHeader>
          {passModal.data && <VisitorPassCard data={passModal.data} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
