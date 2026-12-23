'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Users,
  Clock,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Settings,
  UserCog,
  Activity,
  FileCheck2,
  Smartphone,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

interface DashboardData {
  summary: {
    totalVisitors: number;
    pendingApprovals: number;
    approvedVisitors: number;
    rejectedVisitors: number;
    visitorsCurrentlyInside: number;
    completedVisits: number;
    activeQrPasses: number;
  };
  usersByRole: Record<string, number>;
  dailyTrend: Array<{ date: string; registrations: number; approvals?: number }>;
  departmentBreakdown: Array<{ department: string; count: number }>;
  statusBreakdown: Array<{ name: string; value: number }>;
  otpProviderStatus: {
    provider: string;
    configured: boolean;
    trialNotice: string;
    supportedCountries: string[];
  };
  recentAuditLogs: Array<{
    id: number;
    actorUsername: string | null;
    actorRole: string | null;
    action: string;
    entityType: string;
    entityId: string | null;
    createdAt: string;
  }>;
}

const PIE_COLORS = ['#f59e0b', '#10b981', '#3b82f6', '#64748b', '#ef4444'];

export default function AdminDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/dashboard', { cache: 'no-store' });
      if (res.ok) {
        setData(await res.json());
      } else {
        toast.error('Failed to load admin analytics.');
      }
    } catch {
      toast.error('Network error while loading dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (loading && !data) {
    return <div className="py-16 text-center text-sm text-slate-500">Loading Identiqa Admin Dashboard...</div>;
  }

  const s = data?.summary || {
    totalVisitors: 0,
    pendingApprovals: 0,
    approvedVisitors: 0,
    rejectedVisitors: 0,
    visitorsCurrentlyInside: 0,
    completedVisits: 0,
    activeQrPasses: 0,
  };

  const kpis = [
    { label: 'Total Visitors', value: s.totalVisitors, icon: Users, color: 'text-slate-700' },
    { label: 'Pending Approvals', value: s.pendingApprovals, icon: Clock, color: 'text-amber-600' },
    { label: 'Approved Visitors', value: s.approvedVisitors, icon: CheckCircle2, color: 'text-emerald-600' },
    { label: 'Rejected Visitors', value: s.rejectedVisitors, icon: XCircle, color: 'text-red-600' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50">
            Identiqa Executive Admin Dashboard
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Real-time visitor metrics, RBAC overview, OTP provider health, and security audit trail.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/users">
            <Button variant="outline" size="sm">
              <UserCog className="mr-2 h-4 w-4" />
              Users & Roles
            </Button>
          </Link>
          <Link href="/admin/settings">
            <Button variant="outline" size="sm">
              <Settings className="mr-2 h-4 w-4" />
              Settings
            </Button>
          </Link>
          <Button size="sm" onClick={loadDashboard} disabled={loading}>
            <RefreshCw className={`mr-2 h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* 4 Core KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {kpis.map((kpi) => (
          <Card key={kpi.label} className="border-slate-200 dark:border-slate-800">
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center justify-between text-xs">
                <span>{kpi.label}</span>
                <kpi.icon className={`h-4 w-4 ${kpi.color}`} />
              </CardDescription>
              <CardTitle className="text-2xl font-bold">{kpi.value}</CardTitle>
            </CardHeader>
          </Card>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 border-slate-200 dark:border-slate-800">
          <CardHeader>
            <CardTitle className="text-base">7-Day Visitor Activity</CardTitle>
            <CardDescription>Daily visitor registrations vs approved passes</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.dailyTrend || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <RechartsTooltip />
                <Bar dataKey="registrations" name="Registrations" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                <Bar dataKey="approvals" name="Approved" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="border-slate-200 dark:border-slate-800">
          <CardHeader>
            <CardTitle className="text-base">Status Distribution</CardTitle>
            <CardDescription>Breakdown across visitor lifecycle</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={(data?.statusBreakdown || []).filter((x) => x.value > 0)}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={45}
                  outerRadius={75}
                  paddingAngle={3}
                >
                  {(data?.statusBreakdown || []).map((_, index) => (
                    <Cell key={index} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <RechartsTooltip />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* OTP Status + Users by Role + Recent Audit */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="border-slate-200 dark:border-slate-800">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Smartphone className="h-4 w-4 text-indigo-600" />
              OTP Provider Status
            </CardTitle>
            <CardDescription>Active SMS verification configuration</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Provider</span>
              <Badge variant="outline" className="uppercase font-mono">
                {data?.otpProviderStatus.provider || 'twilio'}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Credentials Loaded</span>
              <Badge
                className={
                  data?.otpProviderStatus.configured
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                    : 'bg-red-100 text-red-800 border-red-200'
                }
              >
                {data?.otpProviderStatus.configured ? 'Configured' : 'Missing Env Vars'}
              </Badge>
            </div>
            <p className="text-xs text-slate-500 rounded-lg bg-slate-50 dark:bg-slate-900 p-3 border">
              {data?.otpProviderStatus.trialNotice}
            </p>
          </CardContent>
        </Card>

        <Card className="border-slate-200 dark:border-slate-800">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <FileCheck2 className="h-4 w-4 text-emerald-600" />
                Administrator Access
              </CardTitle>
              <CardDescription>Single Admin Console & Approval Overview</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5 text-sm">
              {[
                { key: 'admin', label: 'Administrators' },
              ].map((r) => (
                <div key={r.key} className="flex items-center justify-between border-b last:border-b-0 pb-2 last:pb-0">
                  <span className="text-slate-600 dark:text-slate-300">{r.label}</span>
                  <Badge variant="secondary">{data?.usersByRole[r.key] || 0}</Badge>
                </div>
              ))}
              <p className="text-xs text-slate-500 pt-1">
                Receptionist, Security Guard, and Employee logins are disabled; all operations run through the Admin Dashboard.
              </p>
            </CardContent>
        </Card>

        <Card className="border-slate-200 dark:border-slate-800">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Activity className="h-4 w-4 text-blue-600" />
                Recent Audit Events
              </CardTitle>
              <CardDescription>Latest security & approval actions</CardDescription>
            </div>
            <Link href="/admin/audit-logs">
              <Button variant="ghost" size="sm" className="text-xs">
                View All
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {(data?.recentAuditLogs || []).slice(0, 6).map((log) => (
              <div key={log.id} className="flex items-center justify-between text-xs border-b last:border-b-0 pb-2 last:pb-0">
                <div>
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                    {log.action}
                  </span>
                  <p className="text-slate-500">
                    {log.actorUsername || 'public'} ({log.actorRole || 'visitor'}) · {log.entityType}
                  </p>
                </div>
                <span className="text-slate-400">
                  {new Date(log.createdAt).toLocaleTimeString('en-IN', {
                    hour: '2-digit',
                    minute: '2-digit',
                    timeZone: 'Asia/Kolkata',
                  })}
                </span>
              </div>
            ))}
            {(data?.recentAuditLogs || []).length === 0 && (
              <p className="text-xs text-slate-400 py-4 text-center">No audit events recorded yet.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
