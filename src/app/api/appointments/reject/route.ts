import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { appointments, visitors, APPOINTMENT_STATUS } from '@/storage/database/shared/schema';
import { requireAuth } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';
import { getClientIp } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    // Only ADMIN and RECEPTIONIST can reject visitors
    const authResult = requireAuth(request, ['admin', 'receptionist']);
    if (authResult instanceof NextResponse) return authResult;

    const body = await request.json().catch(() => null);
    const appointmentId = Number(body?.appointmentId);
    const rejectReason = typeof body?.rejectReason === 'string' ? body.rejectReason.trim() : '';

    if (!appointmentId || Number.isNaN(appointmentId)) {
      return NextResponse.json({ error: 'Valid appointmentId is required.' }, { status: 400 });
    }

    if (!rejectReason) {
      return NextResponse.json({ error: 'Rejection reason is required.' }, { status: 400 });
    }

    const appointmentList = await db
      .select()
      .from(appointments)
      .where(eq(appointments.id, appointmentId))
      .limit(1);

    if (appointmentList.length === 0) {
      return NextResponse.json({ error: 'Visitor registration not found.' }, { status: 404 });
    }

    const appointment = appointmentList[0];
    if (appointment.status !== APPOINTMENT_STATUS.PENDING_APPROVAL && appointment.status !== 'pending') {
      return NextResponse.json(
        { error: `Cannot reject registration in status "${appointment.status}".` },
        { status: 400 }
      );
    }

    const now = new Date();
    const updated = await db
      .update(appointments)
      .set({
        status: APPOINTMENT_STATUS.REJECTED,
        rejectionReason: rejectReason,
        approvedByUserId: authResult.userId,
        approvedByRole: authResult.role,
        deptApproverId: authResult.username,
        deptApproverName: authResult.name,
        deptApprovalTime: now,
        deptApprovalNotes: rejectReason,
        updatedAt: now,
      })
      .where(eq(appointments.id, appointmentId))
      .returning();

    if (appointment.visitorId) {
      await db
        .update(visitors)
        .set({ status: APPOINTMENT_STATUS.REJECTED, updatedAt: now })
        .where(eq(visitors.id, appointment.visitorId));
    }

    await recordAuditLog({
      actorUserId: authResult.userId,
      actorUsername: authResult.username,
      actorRole: authResult.role,
      action: 'VISITOR_REJECT',
      entityType: 'appointment',
      entityId: appointment.id,
      details: {
        visitorCode: appointment.visitorCode,
        rejectReason,
      },
      ipAddress: getClientIp(request.headers),
      userAgent: request.headers.get('user-agent'),
    });

    return NextResponse.json({
      success: true,
      appointment: updated[0],
      message: 'Visitor request rejected. No QR pass was generated.',
    });
  } catch (error) {
    console.error('[API /api/appointments/reject] Error:', (error as Error).message);
    return NextResponse.json({ error: 'Failed to reject visitor.' }, { status: 500 });
  }
}
