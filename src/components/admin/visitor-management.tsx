'use client';

import { useState, useEffect, useCallback } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Search, Calendar, User, Clock, CheckCircle, XCircle, Hourglass, Building2, Users, Car, Trash2, Download, AlertTriangle, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { usePagination } from '@/hooks/use-pagination';
import { DataPagination } from '@/components/ui/data-pagination';

const fmtDate = (dateStr?: string) => {
  if (!dateStr) return '-';
  const d = dateStr.substring(0, 10);
  const parsed = new Date(`${d}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return d;
  return parsed.toLocaleDateString('en-IN', {
    timeZone: 'UTC',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
};

interface Visitor {
  id: number;
  name: string;
  phone: string;
  company?: string;
  visitObject: string;
  visitPurpose: string;
  visitDate: string;
  appointmentTime?: string;
  visitorType?: string;
  visitorCategory?: string;
  visitorCode?: string;
  status: string;
  totalVisitors?: number;
  createdAt: string;
  checkInTime?: string;
  checkOutTime?: string;
  isLongTerm?: boolean;
  longTermEntryType?: string;
  licensePlate?: string;
  vehicleInfo?: { licensePlate: string; vehicleModel: string; vehicleType: string }[];
  followers?: { id: string; name: string; phone: string; licensePlate: string }[];
}

interface VisitorManagementProps {
  hideSearch?: boolean;
  hideActions?: boolean;
}

const VISITOR_TYPE_LABELS: Record<string, string> = {
  customer: 'Client / Partner',
  supplier: 'Vendor / Supplier',
  applicant: 'Interview Candidate',
  delivery: 'Delivery / Logistics',
  government: 'Government / Auditor',
  visit: 'General Guest',
};

export default function VisitorManagement({ hideSearch = false, hideActions = false }: VisitorManagementProps) {
  const [visitors, setVisitors] = useState<Visitor[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [visitorTypeFilter, setVisitorTypeFilter] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [visitObjectFilter, setVisitObjectFilter] = useState<string>('');
  const [companyFilter, setCompanyFilter] = useState<string>('');
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [visitorToDelete, setVisitorToDelete] = useState<Visitor | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const {
    currentPage,
    totalPages,
    pageSize,
    paginatedData: paginatedVisitors,
    goToPage,
    setPageSize,
    startIndex,
    endIndex,
  } = usePagination({ data: visitors });

  const fetchVisitors = useCallback(async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.append('status', statusFilter);
      if (categoryFilter !== 'all') params.append('category', categoryFilter);
      if (visitorTypeFilter !== 'all') params.append('visitorType', visitorTypeFilter);
      if (dateFrom) params.append('dateFrom', dateFrom);
      if (dateTo) params.append('dateTo', dateTo);
      if (visitObjectFilter) params.append('visitObject', visitObjectFilter);
      if (companyFilter) params.append('company', companyFilter);
      if (searchQuery) params.append('query', searchQuery);

      const res = await fetch(`/api/visitors/management-query?${params.toString()}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const data = await res.json();
        setVisitors(Array.isArray(data.visitors) ? data.visitors : []);
      } else {
        toast.error('Failed to load visitor history.');
      }
    } catch {
      toast.error('Network error while loading visitor history.');
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter, categoryFilter, visitorTypeFilter, dateFrom, dateTo, visitObjectFilter, companyFilter, searchQuery]);

  useEffect(() => {
    fetchVisitors();
  }, [fetchVisitors]);

  const handleDeleteConfirm = async () => {
    if (!visitorToDelete) return;
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/visitors/delete?id=${visitorToDelete.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok) {
        toast.success('Record removed.');
        setDeleteDialogOpen(false);
        setVisitorToDelete(null);
        fetchVisitors();
      } else {
        toast.error(data.error || 'Failed to delete record.');
      }
    } catch {
      toast.error('Network error while deleting record.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleExportCsv = () => {
    if (visitors.length === 0) {
      toast.error('No records to export.');
      return;
    }
    const headers = [
      'Reference Code',
      'Status',
      'Visitor Type',
      'Name',
      'Phone',
      'Host',
      'Visit Date',
      'Visit Time',
      'Check-In',
      'Check-Out',
      'Company',
      'Purpose',
    ];
    const escapeCell = (val: unknown) => `"${String(val ?? '').replaceAll('"', '""')}"`;
    const rows = visitors.map((v) =>
      [
        v.visitorCode || '',
        v.status,
        VISITOR_TYPE_LABELS[v.visitorType || ''] || v.visitorType || '',
        v.name,
        v.phone,
        v.visitObject,
        v.visitDate,
        v.appointmentTime || '',
        v.checkInTime || '',
        v.checkOutTime || '',
        v.company || '',
        v.visitPurpose,
      ]
        .map(escapeCell)
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `identiqa-visitors-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success('Visitor history exported to CSV.');
  };

  const getStatusBadge = (status: string) => {
    const normalized = status?.toUpperCase();
    switch (normalized) {
      case 'PENDING_APPROVAL':
      case 'PENDING':
        return (
          <Badge className="bg-amber-100 text-amber-800 border-amber-200">
            <Hourglass className="mr-1 h-3 w-3" />
            Pending Approval
          </Badge>
        );
      case 'APPROVED':
      case 'SCHEDULED':
        return (
          <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200">
            <CheckCircle className="mr-1 h-3 w-3" />
            Approved
          </Badge>
        );
      case 'CHECKED_IN':
        return (
          <Badge className="bg-blue-100 text-blue-800 border-blue-200">
            <User className="mr-1 h-3 w-3" />
            Checked In
          </Badge>
        );
      case 'CHECKED_OUT':
        return (
          <Badge variant="secondary">
            <CheckCircle className="mr-1 h-3 w-3" />
            Completed
          </Badge>
        );
      case 'REJECTED':
        return (
          <Badge variant="destructive">
            <XCircle className="mr-1 h-3 w-3" />
            Rejected
          </Badge>
        );
      case 'CANCELLED':
        return <Badge variant="outline">Cancelled</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const getPassBadge = (visitorType?: string) => {
    if (visitorType === 'customer') {
      return <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200">Green Pass</Badge>;
    }
    if (visitorType === 'government' || visitorType === 'visit') {
      return <Badge className="bg-amber-100 text-amber-800 border-amber-200">Yellow Pass</Badge>;
    }
    return <Badge className="bg-red-100 text-red-800 border-red-200">Red Pass</Badge>;
  };

  return (
    <div className="space-y-6">
      {!hideSearch && (
        <Card className="border-slate-200 dark:border-slate-800">
          <CardContent className="pt-6 space-y-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search reference code, name, company, phone, or host..."
                  className="pl-9"
                />
              </div>
              <div className="flex gap-2">
                <Button onClick={fetchVisitors} disabled={isLoading}>
                  <RefreshCw className={`mr-2 h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
                  Refresh
                </Button>
                <Button variant="outline" onClick={handleExportCsv}>
                  <Download className="mr-2 h-4 w-4" />
                  Export CSV
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="All Statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="PENDING_APPROVAL">Pending Approval</SelectItem>
                  <SelectItem value="APPROVED">Approved</SelectItem>
                  <SelectItem value="CHECKED_IN">Checked In</SelectItem>
                  <SelectItem value="CHECKED_OUT">Completed</SelectItem>
                  <SelectItem value="REJECTED">Rejected</SelectItem>
                </SelectContent>
              </Select>

              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="All Categories" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Categories</SelectItem>
                  <SelectItem value="business">Business</SelectItem>
                  <SelectItem value="affairs">Operations / Vendor</SelectItem>
                  <SelectItem value="special">Special / Guest</SelectItem>
                </SelectContent>
              </Select>

              <Select value={visitorTypeFilter} onValueChange={setVisitorTypeFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="All Visitor Types" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Visitor Types</SelectItem>
                  <SelectItem value="customer">Client / Partner</SelectItem>
                  <SelectItem value="supplier">Vendor / Supplier</SelectItem>
                  <SelectItem value="applicant">Interview Candidate</SelectItem>
                  <SelectItem value="delivery">Delivery / Logistics</SelectItem>
                  <SelectItem value="government">Government / Auditor</SelectItem>
                  <SelectItem value="visit">General Guest</SelectItem>
                </SelectContent>
              </Select>

              <Input
                value={visitObjectFilter}
                onChange={(e) => setVisitObjectFilter(e.target.value)}
                placeholder="Filter by host name"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                aria-label="From date"
              />
              <Input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                aria-label="To date"
              />
              <Input
                value={companyFilter}
                onChange={(e) => setCompanyFilter(e.target.value)}
                placeholder="Filter by company / organization"
              />
            </div>
          </CardContent>
        </Card>
      )}

      <Card className="border-slate-200 dark:border-slate-800">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Users className="h-4 w-4 text-slate-600" />
            Visitor Records ({visitors.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Visitor Type</TableHead>
                  <TableHead>Visitor Details</TableHead>
                  <TableHead>Host</TableHead>
                  <TableHead>Scheduled</TableHead>
                  <TableHead>Check-In</TableHead>
                  <TableHead>Check-Out</TableHead>
                  <TableHead>Vehicle</TableHead>
                  <TableHead>Company</TableHead>
                  <TableHead>Purpose</TableHead>
                  <TableHead>Pass Tier</TableHead>
                  {!hideActions && <TableHead className="text-right">Actions</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedVisitors.map((v, idx) => (
                  <TableRow key={v.id}>
                    <TableCell className="text-xs text-slate-500">{startIndex + idx}</TableCell>
                    <TableCell>{getStatusBadge(v.status)}</TableCell>
                    <TableCell className="text-xs">
                      <Badge variant="outline">
                        {VISITOR_TYPE_LABELS[v.visitorType || ''] || v.visitorType || 'Guest'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs">
                      <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1">
                        <User className="h-3 w-3 text-slate-400" />
                        {v.name}
                      </div>
                      <div className="text-slate-500">{v.phone}</div>
                      {v.visitorCode && (
                        <div className="font-mono text-[11px] text-indigo-600">Ref: {v.visitorCode}</div>
                      )}
                    </TableCell>
                    <TableCell className="text-xs font-medium">{v.visitObject}</TableCell>
                    <TableCell className="text-xs whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        <Calendar className="h-3 w-3 text-slate-400" />
                        {fmtDate(v.visitDate)}
                      </div>
                      {v.appointmentTime && (
                        <div className="text-slate-500 flex items-center gap-1">
                          <Clock className="h-3 w-3 text-slate-400" />
                          {v.appointmentTime}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-slate-500">{v.checkInTime || '-'}</TableCell>
                    <TableCell className="text-xs text-slate-500">{v.checkOutTime || '-'}</TableCell>
                    <TableCell className="text-xs text-slate-500">
                      {v.licensePlate ? (
                        <span className="flex items-center gap-1">
                          <Car className="h-3 w-3" />
                          {v.licensePlate}
                        </span>
                      ) : (
                        'None'
                      )}
                    </TableCell>
                    <TableCell className="text-xs">
                      <span className="flex items-center gap-1">
                        <Building2 className="h-3 w-3 text-slate-400" />
                        {v.company || '-'}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs max-w-[180px] truncate">{v.visitPurpose}</TableCell>
                    <TableCell>{getPassBadge(v.visitorType)}</TableCell>
                    {!hideActions && (
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-red-600 hover:text-red-700"
                          onClick={() => {
                            setVisitorToDelete(v);
                            setDeleteDialogOpen(true);
                          }}
                          aria-label="Delete record"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
                {!isLoading && visitors.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={hideActions ? 12 : 13} className="text-center py-8 text-sm text-slate-400">
                      No visitor records found.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          <DataPagination
            currentPage={currentPage}
            totalPages={totalPages}
            pageSize={pageSize}
            total={visitors.length}
            startIndex={startIndex}
            endIndex={endIndex}
            onPageChange={goToPage}
            onPageSizeChange={setPageSize}
          />
        </CardContent>
      </Card>

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-red-600" />
              Delete Visitor Record?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This action permanently removes {visitorToDelete?.name} ({visitorToDelete?.visitorCode}) from active records. Only administrators can delete records.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteConfirm}
              disabled={isDeleting}
              className="bg-red-600 hover:bg-red-700"
            >
              {isDeleting ? 'Deleting...' : 'Confirm Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
