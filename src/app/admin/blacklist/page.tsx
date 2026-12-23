'use client';

import * as React from 'react';
import { toast } from 'sonner';
import { Ban, Plus, Search, RefreshCw, Trash2, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { usePagination } from '@/hooks/use-pagination';
import { DataPagination } from '@/components/ui/data-pagination';

interface BlacklistItem {
  id: number;
  name: string;
  idCard: string;
  phone: string | null;
  reason: string;
  blacklistedBy: string;
  isPermanent: boolean;
  expiryDate: string | null;
  createdAt: string;
}

export default function BlacklistManagementPage() {
  const [blacklist, setBlacklist] = React.useState<BlacklistItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [addDialogOpen, setAddDialogOpen] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [newItem, setNewItem] = React.useState({
    name: '',
    idCard: '',
    phone: '',
    reason: '',
    isPermanent: false,
    expiryDate: '',
  });

  const {
    currentPage,
    totalPages,
    pageSize,
    paginatedData: paginatedBlacklist,
    goToPage,
    setPageSize,
    startIndex,
    endIndex,
  } = usePagination({ data: blacklist });

  const fetchBlacklist = React.useCallback(async () => {
    setLoading(true);
    try {
      const url = searchQuery
        ? `/api/admin/blacklist?query=${encodeURIComponent(searchQuery)}`
        : '/api/admin/blacklist';
      const response = await fetch(url, { cache: 'no-store' });
      if (response.ok) {
        setBlacklist(await response.json());
      } else {
        toast.error('Failed to load blacklist.');
      }
    } catch {
      toast.error('Network error while loading blacklist.');
    } finally {
      setLoading(false);
    }
  }, [searchQuery]);

  React.useEffect(() => {
    fetchBlacklist();
  }, [fetchBlacklist]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/blacklist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newItem),
      });
      const data = await res.json();
      if (res.ok) {
        toast.success('Added to security blacklist.');
        setAddDialogOpen(false);
        setNewItem({ name: '', idCard: '', phone: '', reason: '', isPermanent: false, expiryDate: '' });
        fetchBlacklist();
      } else {
        toast.error(data.error || 'Failed to add blacklist entry.');
      }
    } catch {
      toast.error('Network error while adding blacklist entry.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemove = async (id: number) => {
    try {
      const res = await fetch(`/api/blacklist/${id}`, { method: 'DELETE' });
      if (res.ok) {
        toast.success('Removed from blacklist.');
        fetchBlacklist();
      } else {
        toast.error('Failed to remove blacklist entry.');
      }
    } catch {
      toast.error('Network error while removing entry.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50 flex items-center gap-2">
            <Ban className="h-6 w-6 text-red-600" />
            Security Blacklist
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Block restricted individuals during registration, approval, and gate check-in.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={fetchBlacklist} disabled={loading}>
            <RefreshCw className={`mr-2 h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button size="sm" onClick={() => setAddDialogOpen(true)} className="bg-red-600 hover:bg-red-700 text-white">
            <Plus className="mr-2 h-4 w-4" />
            Add Blacklist Entry
          </Button>
        </div>
      </div>

      <Card className="border-slate-200 dark:border-slate-800">
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <CardTitle className="text-base">Restricted Entries ({blacklist.length})</CardTitle>
              <CardDescription>Matched automatically against ID references and check-in scans</CardDescription>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, ID, or phone..."
                className="pl-9 h-9"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>ID Reference</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>Duration</TableHead>
                  <TableHead>Added By</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedBlacklist.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-medium">{item.name}</TableCell>
                    <TableCell className="font-mono text-xs">{item.idCard}</TableCell>
                    <TableCell className="text-xs">{item.phone || '-'}</TableCell>
                    <TableCell className="text-xs max-w-xs truncate">{item.reason}</TableCell>
                    <TableCell>
                      {item.isPermanent ? (
                        <Badge variant="destructive">Permanent</Badge>
                      ) : (
                        <Badge variant="outline">
                          Until {item.expiryDate ? new Date(item.expiryDate).toLocaleDateString('en-IN') : '-'}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-slate-500">{item.blacklistedBy}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-red-600"
                        onClick={() => handleRemove(item.id)}
                        aria-label="Remove"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {!loading && blacklist.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8 text-sm text-slate-400">
                      No blacklist entries recorded.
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
            total={blacklist.length}
            startIndex={startIndex}
            endIndex={endIndex}
            onPageChange={goToPage}
            onPageSizeChange={setPageSize}
          />
        </CardContent>
      </Card>

      <Dialog open={addDialogOpen} onOpenChange={setAddDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-red-600" />
              Add Security Blacklist Entry
            </DialogTitle>
            <DialogDescription>Prevent this individual from registering or entering Identiqa offices.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAdd} className="space-y-3">
            <div className="space-y-1">
              <Label>Full Name *</Label>
              <Input
                required
                value={newItem.name}
                onChange={(e) => setNewItem({ ...newItem, name: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>ID / Reference *</Label>
              <Input
                required
                value={newItem.idCard}
                onChange={(e) => setNewItem({ ...newItem, idCard: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Mobile Number (Optional)</Label>
              <Input
                value={newItem.phone}
                onChange={(e) => setNewItem({ ...newItem, phone: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Reason *</Label>
              <Textarea
                required
                rows={2}
                value={newItem.reason}
                onChange={(e) => setNewItem({ ...newItem, reason: e.target.value })}
              />
            </div>
            <div className="flex items-center justify-between pt-1">
              <Label>Permanent Restriction</Label>
              <Switch
                checked={newItem.isPermanent}
                onCheckedChange={(v) => setNewItem({ ...newItem, isPermanent: v })}
              />
            </div>
            {!newItem.isPermanent && (
              <div className="space-y-1">
                <Label>Expiry Date</Label>
                <Input
                  type="date"
                  value={newItem.expiryDate}
                  onChange={(e) => setNewItem({ ...newItem, expiryDate: e.target.value })}
                />
              </div>
            )}
            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setAddDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting} className="bg-red-600 hover:bg-red-700 text-white">
                {submitting ? 'Saving...' : 'Add Entry'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
