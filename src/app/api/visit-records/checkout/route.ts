import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import {
  visitRecords,
  appointments,
  visitors,
  longTermVehicles,
  APPOINTMENT_STATUS,
} from '@/storage/database/shared/schema';
import { eq, and, or, isNull } from 'drizzle-orm';
import { requireAuth } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';
import { getClientIp } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const authResult = requireAuth(request, ['admin', 'security']);
    if (authResult instanceof NextResponse) return authResult;

    const body = await request.json().catch(() => null);
    if (!body) {
      return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
    }

    const { visitorIdCard, visitorPhone, notes, visitRecordId, appointmentId } = body;

    let record;

    if (visitRecordId) {
      const records = await db
        .select()
        .from(visitRecords)
        .where(eq(visitRecords.id, Number(visitRecordId)));
      if (records.length === 0) {
        return NextResponse.json({ error: 'No active check-in record found.' }, { status: 404 });
      }
      record = records[0];
    } else if (appointmentId) {
      const records = await db
        .select()
        .from(visitRecords)
        .where(and(eq(visitRecords.appointmentId, Number(appointmentId)), isNull(visitRecords.checkOutTime)));
      if (records.length === 0) {
        return NextResponse.json(
          { error: 'Visitor has not checked in or has already checked out.' },
          { status: 400 }
        );
      }
      record = records[records.length - 1];
    } else {
      if (!visitorIdCard && !visitorPhone) {
        return NextResponse.json({ error: 'Visit record ID, appointment ID, or phone is required.' }, { status: 400 });
      }

      const records = await db
        .select()
        .from(visitRecords)
        .where(
          and(
            or(eq(visitRecords.visitorIdCard, visitorIdCard || ''), eq(visitRecords.visitorPhone, visitorPhone || '')),
            isNull(visitRecords.checkOutTime)
          )
        )
        .orderBy(visitRecords.checkInTime);

      if (records.length === 0) {
        return NextResponse.json(
          { error: 'No active check-in found for this visitor. Cannot check out before check-in.' },
          { status: 400 }
        );
      }

      record = records[records.length - 1];
    }

    if (!record.checkInTime || record.visitStatus !== 'visiting') {
      return NextResponse.json(
        { error: 'Cannot check out a visitor who is not currently checked in.' },
        { status: 400 }
      );
    }

    if (record.checkOutTime) {
      return NextResponse.json({ error: 'Visitor has already checked out.' }, { status: 400 });
    }

    const now = new Date();
    const updated = await db
      .update(visitRecords)
      .set({
        checkOutTime: now,
        checkedOutByUserId: authResult.userId,
        checkedOutByName: authResult.name,
        visitStatus: 'completed',
        notes: notes || record.notes,
        updatedAt: now,
      })
      .where(eq(visitRecords.id, record.id))
      .returning();

    if (record.appointmentId) {
      await db
        .update(appointments)
        .set({ status: APPOINTMENT_STATUS.CHECKED_OUT, updatedAt: now })
        .where(eq(appointments.id, record.appointmentId));
    }

    if (record.visitorId) {
      await db
        .update(visitors)
        .set({ status: APPOINTMENT_STATUS.CHECKED_OUT, updatedAt: now })
        .where(eq(visitors.id, record.visitorId));
    }

    if (record.longTermVehicleId) {
      await db
        .update(longTermVehicles)
        .set({ isOnSite: false, updatedAt: now })
        .where(eq(longTermVehicles.id, record.longTermVehicleId));
    }

    await recordAuditLog({
      actorUserId: authResult.userId,
      actorUsername: authResult.username,
      actorRole: authResult.role,
      action: 'GUARD_CHECK_OUT',
      entityType: 'visit_record',
      entityId: record.id,
      details: {
        appointmentId: record.appointmentId,
        passNumber: record.passNumber,
      },
      ipAddress: getClientIp(request.headers),
      userAgent: request.headers.get('user-agent'),
    });

    return NextResponse.json(updated[0]);
  } catch (error) {
    console.error('[API /api/visit-records/checkout] Error:', (error as Error).message);
    return NextResponse.json({ error: 'Check-out failed.' }, { status: 500 });
  }
}
