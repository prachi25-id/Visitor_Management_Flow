'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { UserCog, UserPlus, Search, Trash2, RefreshCw, Shield, Edit } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { toast } from 'sonner';

interface UserRow {
  id: number;
  username: string;
  name: string;
  email?: string | null;
  role: string;
  status: string;
  employeeId?: string | null;
  department?: string | null;
  phone?: string | null;
  createdAt: string;
}

const ROLE_LABELS: Record<string, string> = {
  admin: 'Administrator',
  receptionist: 'Receptionist',
  security: 'Security Guard',
  employee: 'Host / Employee',
};

const ROLE_BADGE: Record<string, string> = {
  admin: 'bg-slate-900 text-white',
  receptionist: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  security: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  employee: 'bg-blue-100 text-blue-800 border-blue-200',
};

export default function UsersManagementPage() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');

  const [createOpen, setCreateOpen] = useState(false);
  const [newUser, setNewUser] = useState({
    username: '',
    name: '',
    email: '',
    role: 'admin',
    department: '',
    phone: '',
    password: '',
  });
  const [saving, setSaving] = useState(false);

  const [editUser, setEditUser] = useState<UserRow | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/users', { cache: 'no-store' });
      if (res.ok) {
        setUsers(await res.json());
      } else {
        toast.error('Failed to load user accounts.');
      }
    } catch {
      toast.error('Network error while loading users.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newUser),
      });
      const data = await res.json();
      if (res.ok) {
        toast.success(`Created account @${data.username}`);
        setCreateOpen(false);
        setNewUser({
          username: '',
          name: '',
          email: '',
          role: 'admin',
          department: '',
          phone: '',
          password: '',
        });
        loadUsers();
      } else {
        toast.error(data.error || 'Failed to create user.');
      }
    } catch {
      toast.error('Network error while creating user.');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editUser) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/users/${editUser.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editUser),
      });
      const data = await res.json();
      if (res.ok) {
        toast.success('User updated.');
        setEditUser(null);
        loadUsers();
      } else {
        toast.error(data.error || 'Update failed.');
      }
    } catch {
      toast.error('Network error while updating user.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (u: UserRow) => {
    try {
      const res = await fetch(`/api/admin/users/${u.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok) {
        toast.success(`Deleted @${u.username}`);
        loadUsers();
      } else {
        toast.error(data.error || 'Delete failed.');
      }
    } catch {
      toast.error('Network error while deleting user.');
    }
  };

  const filtered = users.filter((u) => {
    if (roleFilter !== 'all' && u.role !== roleFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      u.username.toLowerCase().includes(q) ||
      u.name.toLowerCase().includes(q) ||
      (u.department && u.department.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50 flex items-center gap-2">
            <UserCog className="h-6 w-6 text-slate-700" />
            User & Role Management
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Manage Identiqa Technologies Administrator accounts.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={loadUsers} disabled={loading}>
            <RefreshCw className={`mr-2 h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button size="sm" onClick={() => setCreateOpen(true)} className="bg-slate-900 hover:bg-slate-800 text-white">
            <UserPlus className="mr-2 h-4 w-4" />
            Add Admin Account
          </Button>
        </div>
      </div>

      {/* Role Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {(['admin'] as const).map((role) => (
          <Card
            key={role}
            className="cursor-pointer hover:border-slate-400 transition-colors"
            onClick={() => setRoleFilter(roleFilter === role ? 'all' : role)}
          >
            <CardHeader className="pb-2">
              <CardDescription className="text-xs flex items-center justify-between">
                <span>Active Administrators</span>
                <Shield className="h-3.5 w-3.5 text-slate-400" />
              </CardDescription>
              <CardTitle className="text-2xl">
                {users.filter((u) => u.role === role && u.status === 'active').length}
              </CardTitle>
            </CardHeader>
          </Card>
        ))}
      </div>

      <Card className="border-slate-200 dark:border-slate-800">
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search username, name, department..."
                className="pl-9 h-9"
              />
            </div>
            <Select value={roleFilter} onValueChange={setRoleFilter}>
              <SelectTrigger className="w-48 h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Accounts</SelectItem>
                <SelectItem value="admin">Administrator</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Username</TableHead>
                  <TableHead>Full Name</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell className="font-mono text-xs font-semibold">@{u.username}</TableCell>
                    <TableCell className="text-sm font-medium">{u.name}</TableCell>
                    <TableCell>
                      <Badge className={ROLE_BADGE[u.role] || 'bg-slate-100 text-slate-700'}>
                        {ROLE_LABELS[u.role] || u.role}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-slate-600">{u.department || '-'}</TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={
                          u.status === 'active'
                            ? 'text-emerald-700 border-emerald-200 bg-emerald-50/60'
                            : 'text-red-700 border-red-200 bg-red-50/60'
                        }
                      >
                        {u.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right space-x-1">
                      <Button variant="ghost" size="icon" onClick={() => setEditUser(u)} aria-label="Edit user">
                        <Edit className="h-4 w-4" />
                      </Button>
                      {u.username !== 'admin' && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-red-600 hover:text-red-700"
                          onClick={() => handleDelete(u)}
                          aria-label="Delete user"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
                {!loading && filtered.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-sm text-slate-400">
                      No matching users found.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Create User Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Create Administrator Account</DialogTitle>
            <DialogDescription>Provision an Administrator account for the Identiqa VMS Console.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="space-y-1">
              <Label>Username / Employee ID *</Label>
              <Input
                required
                value={newUser.username}
                onChange={(e) => setNewUser({ ...newUser, username: e.target.value })}
                placeholder="e.g. reception_desk2"
              />
            </div>
            <div className="space-y-1">
              <Label>Full Name *</Label>
              <Input
                required
                value={newUser.name}
                onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
                placeholder="e.g. Kavya Menon"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Role *</Label>
                <Select value={newUser.role} onValueChange={(v) => setNewUser({ ...newUser, role: v })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="admin">Administrator</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Department</Label>
                <Input
                  value={newUser.department}
                  onChange={(e) => setNewUser({ ...newUser, department: e.target.value })}
                  placeholder="Front Desk"
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Initial Password (min 8 chars) *</Label>
              <Input
                type="password"
                required
                minLength={8}
                value={newUser.password}
                onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                placeholder="Strong initial password"
              />
            </div>
            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Creating...' : 'Create Account'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit User Modal */}
      <Dialog open={Boolean(editUser)} onOpenChange={(o) => !o && setEditUser(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Account @{editUser?.username}</DialogTitle>
          </DialogHeader>
          {editUser && (
            <form onSubmit={handleUpdate} className="space-y-3">
              <div className="space-y-1">
                <Label>Full Name</Label>
                <Input
                  required
                  value={editUser.name}
                  onChange={(e) => setEditUser({ ...editUser, name: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Role</Label>
                  <Select
                    value={editUser.role}
                    onValueChange={(v) => setEditUser({ ...editUser, role: v })}
                    disabled={editUser.username === 'admin'}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="admin">Administrator</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Status</Label>
                  <Select
                    value={editUser.status}
                    onValueChange={(v) => setEditUser({ ...editUser, status: v })}
                    disabled={editUser.username === 'admin'}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="inactive">Inactive</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-1">
                <Label>Department</Label>
                <Input
                  value={editUser.department || ''}
                  onChange={(e) => setEditUser({ ...editUser, department: e.target.value })}
                />
              </div>
              <DialogFooter className="pt-2">
                <Button type="button" variant="outline" onClick={() => setEditUser(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Changes'}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
