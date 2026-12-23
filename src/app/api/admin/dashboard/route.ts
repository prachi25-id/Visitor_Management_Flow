import { NextRequest, NextResponse } from 'next/server';
import { desc } from 'drizzle-orm';
import { db } from '@/lib/db';
import {
  appointments,
  visitRecords,
  users,
  auditLogs,
  qrPasses,
} from '@/storage/database/shared/schema';
import { requireAuth } from '@/lib/auth';
import { getOtpProvider } from '@/lib/otp';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(request: NextRequest) {
  try {
    const authResult = requireAuth(request, ['admin']);
    if (authResult instanceof NextResponse) return authResult;

    const [allAppointments, allVisitRecords, allUsers, recentAuditLogs, allPasses] = await Promise.all([
      db.select().from(appointments),
      db.select().from(visitRecords),
      db
        .select({
          id: users.id,
          role: users.role,
          status: users.status,
        })
        .from(users),
      db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(20),
      db.select({ id: qrPasses.id, status: qrPasses.status }).from(qrPasses),
    ]);

    const totalVisitors = allAppointments.length;
    const pendingApprovals = allAppointments.filter(
      (a) => a.status === 'PENDING_APPROVAL' || a.status === 'pending'
    ).length;
    const approvedVisitors = allAppointments.filter(
      (a) => a.status === 'APPROVED' || a.status === 'scheduled'
    ).length;
    const rejectedVisitors = allAppointments.filter(
      (a) => a.status === 'REJECTED' || a.status === 'rejected'
    ).length;
    const visitorsCurrentlyInside = allVisitRecords.filter(
      (r) => r.checkInTime && !r.checkOutTime && r.visitStatus === 'visiting'
    ).length;
    const completedVisits = allVisitRecords.filter(
      (r) => r.checkOutTime || r.visitStatus === 'completed'
    ).length;

    // Last 7 days daily breakdown
    const dailyMap = new Map<string, { date: string; registrations: number; approvals: number }>();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400_000);
      const key = d.toISOString().slice(0, 10);
      dailyMap.set(key, { date: key, registrations: 0, approvals: 0 });
    }
    for (const apt of allAppointments) {
      const key = new Date(apt.createdAt).toISOString().slice(0, 10);
      const bucket = dailyMap.get(key);
      if (bucket) bucket.registrations += 1;
      if (apt.deptApprovalTime) {
        const approvalKey = new Date(apt.deptApprovalTime).toISOString().slice(0, 10);
        const approvalBucket = dailyMap.get(approvalKey);
        if (approvalBucket) approvalBucket.approvals += 1;
      }
    }

    // Department breakdown
    const deptCounts: Record<string, number> = {};
    for (const apt of allAppointments) {
      const dept = apt.department || 'General';
      deptCounts[dept] = (deptCounts[dept] || 0) + 1;
    }

    const departmentChart = Object.entries(deptCounts)
      .map(([department, count]) => ({ department, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    const roleCounts = allUsers.reduce<Record<string, number>>((acc, u) => {
      acc[u.role] = (acc[u.role] || 0) + 1;
      return acc;
    }, {});

    const otpStatus = getOtpProvider().getStatus();

    return NextResponse.json({
      summary: {
        totalVisitors,
        pendingApprovals,
        approvedVisitors,
        rejectedVisitors,
        visitorsCurrentlyInside,
        completedVisits,
        activeQrPasses: allPasses.filter((p) => p.status === 'ACTIVE').length,
      },
      usersByRole: roleCounts,
      dailyTrend: Array.from(dailyMap.values()),
      departmentBreakdown: departmentChart,
      statusBreakdown: [
        { name: 'Pending Approval', value: pendingApprovals },
        { name: 'Approved', value: approvedVisitors },
        { name: 'Rejected', value: rejectedVisitors },
      ],
      otpProviderStatus: otpStatus,
      recentAuditLogs,
    });
  } catch (error) {
    console.error('[API /api/admin/dashboard] Error:', (error as Error).message);
    return NextResponse.json({ error: 'Failed to load admin analytics.' }, { status: 500 });
  }
}
