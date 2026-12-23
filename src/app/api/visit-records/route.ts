import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import {
  visitors,
  visitRecords,
  appointments,
  vehicles,
  longTermVehicles,
  qrPasses,
  VISITOR_TYPE_CONFIG,
  APPOINTMENT_STATUS,
} from '@/storage/database/shared/schema';
import { desc, eq, or } from 'drizzle-orm';
import { requireAuth } from '@/lib/auth';
import { checkBlacklist } from '@/lib/blacklist';
import { recordAuditLog } from '@/lib/audit';
import { getClientIp } from '@/lib/rate-limit';
import { maskPhoneNumber } from '@/lib/phone';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(request: NextRequest) {
  try {
    const authResult = requireAuth(request, ['admin', 'security', 'receptionist']);
    if (authResult instanceof NextResponse) return authResult;

    const records = await db.select().from(visitRecords).orderBy(desc(visitRecords.checkInTime));
    return NextResponse.json(records);
  } catch {
    return NextResponse.json({ error: 'Failed to load visit records.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const clientIp = getClientIp(request.headers);
  const userAgent = request.headers.get('user-agent');

  try {
    const authResult = requireAuth(request, ['admin', 'security']);
    if (authResult instanceof NextResponse) return authResult;

    const body = await request.json().catch(() => null);
    if (!body) {
      return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
    }

    const { visitorIdCard, visitorPhone, appointmentId, isLongTermVehicle } = body;

    if (visitorIdCard) {
      const blacklisted = await checkBlacklist(visitorIdCard);
      if (blacklisted) {
        return NextResponse.json(
          { error: 'Visitor is on the security blacklist. Entry denied.', blacklisted: true },
          { status: 403 }
        );
      }
    }

    if (isLongTermVehicle || (appointmentId && appointmentId < 0)) {
      const longTermVehicleId = Math.abs(appointmentId || 0);
      const longTermVehicleList = await db
        .select()
        .from(longTermVehicles)
        .where(eq(longTermVehicles.id, longTermVehicleId));

      if (longTermVehicleList.length === 0) {
        return NextResponse.json({ error: 'Long-term pass record not found.' }, { status: 404 });
      }

      const vehicle = longTermVehicleList[0];
      if (vehicle.status !== 'active') {
        return NextResponse.json({ error: 'Long-term pass is inactive.' }, { status: 400 });
      }
      if (vehicle.isOnSite) {
        return NextResponse.json({ error: 'Visitor/vehicle is already checked in.' }, { status: 409 });
      }

      const passNumber = `L${Date.now().toString().slice(-6)}`;
      const now = new Date();
      const visitRecord = await db
        .insert(visitRecords)
        .values({
          visitorId: 0,
          visitorName: vehicle.driverName || vehicle.personName || 'Long-Term Pass',
          visitorIdCard: '',
          visitorPhone: vehicle.driverPhone || vehicle.personPhone || '',
          appointmentId: null,
          longTermVehicleId,
          visitorType: 'long_term_supplier',
          visitorCategory: 'business',
          visitObject: vehicle.company || 'Long-Term Pass',
          visitPurpose: 'Long-term access',
          passNumber,
          passColor: 'yellow',
          checkInTime: now,
          checkOutTime: null,
          checkedInByUserId: authResult.userId,
          checkedInByName: authResult.name,
          visitStatus: 'visiting',
          riskLevel: 'green',
          notes: `Long-term check-in - ${vehicle.licensePlate || 'Personnel'}`,
        })
        .returning();

      await db
        .update(longTermVehicles)
        .set({ isOnSite: true, lastVisitRecordId: visitRecord[0].id, updatedAt: now })
        .where(eq(longTermVehicles.id, longTermVehicleId));

      return NextResponse.json(
        {
          ...visitRecord[0],
          totalVisitors: 1,
          vehicleInfo: [{ licensePlate: vehicle.licensePlate, vehicleModel: vehicle.vehicleModel || 'Unknown' }],
        },
        { status: 201 }
      );
    }

    if (appointmentId) {
      const appointmentList = await db
        .select()
        .from(appointments)
        .where(eq(appointments.id, Number(appointmentId)))
        .limit(1);

      if (appointmentList.length === 0) {
        return NextResponse.json({ error: 'Visitor registration not found.' }, { status: 404 });
      }

      const appointment = appointmentList[0];

      // Prevent duplicate check-in
      if (
        appointment.status === APPOINTMENT_STATUS.CHECKED_IN ||
        appointment.status === 'checked_in' ||
        appointment.status === APPOINTMENT_STATUS.CHECKED_OUT ||
        appointment.status === 'checked_out'
      ) {
        return NextResponse.json(
          { error: 'Visitor has already checked in. Duplicate check-in is not allowed.' },
          { status: 409 }
        );
      }

      // Only APPROVED (or legacy scheduled) visitors can check in
      if (appointment.status !== APPOINTMENT_STATUS.APPROVED && appointment.status !== 'scheduled') {
        return NextResponse.json(
          { error: `Cannot check in visitor with status "${appointment.status}". Receptionist approval is required.` },
          { status: 400 }
        );
      }

      if (appointment.visitorIdCard) {
        const blacklisted = await checkBlacklist(appointment.visitorIdCard);
        if (blacklisted) {
          return NextResponse.json(
            { error: 'Visitor is on the security blacklist. Entry denied.', blacklisted: true },
            { status: 403 }
          );
        }
      }

      const now = new Date();
      const passRows = await db
        .select()
        .from(qrPasses)
        .where(eq(qrPasses.appointmentId, appointment.id))
        .limit(1);

      const passNumber =
        passRows[0]?.passCode || `IDQ-${Date.now().toString().slice(-6)}-${appointment.id}`;

      const config = appointment.visitorType
        ? VISITOR_TYPE_CONFIG[appointment.visitorType]
        : VISITOR_TYPE_CONFIG.customer;

      const [visitRecord] = await db
        .insert(visitRecords)
        .values({
          visitorId: appointment.visitorId || 0,
          visitorName: appointment.visitorName,
          visitorIdCard: appointment.visitorIdCard || '',
          visitorPhone: maskPhoneNumber(appointment.visitorPhone),
          appointmentId: appointment.id,
          qrPassId: passRows[0]?.id ?? null,
          visitorType: appointment.visitorType || 'customer',
          visitorCategory: appointment.visitorCategory || 'business',
          visitObject: appointment.visitObject,
          visitPurpose: appointment.visitPurpose,
          passNumber,
          passColor: config?.passColor || 'green',
          checkInTime: now,
          checkOutTime: null,
          checkedInByUserId: authResult.userId,
          checkedInByName: authResult.name,
          visitStatus: 'visiting',
          riskLevel: 'green',
          notes: appointment.notes,
        })
        .returning();

      if (passRows[0] && passRows[0].status === 'ACTIVE') {
        await db
          .update(qrPasses)
          .set({
            status: 'USED',
            usedAt: now,
            usedByGuardId: authResult.userId,
            visitRecordId: visitRecord.id,
            updatedAt: now,
          })
          .where(eq(qrPasses.id, passRows[0].id));
      }

      await db
        .update(appointments)
        .set({ status: APPOINTMENT_STATUS.CHECKED_IN, updatedAt: now })
        .where(eq(appointments.id, appointment.id));

      if (appointment.visitorId) {
        await db
          .update(visitors)
          .set({ status: APPOINTMENT_STATUS.CHECKED_IN, updatedAt: now })
          .where(eq(visitors.id, appointment.visitorId));
      }

      await recordAuditLog({
        actorUserId: authResult.userId,
        actorUsername: authResult.username,
        actorRole: authResult.role,
        action: 'GUARD_CHECK_IN',
        entityType: 'visit_record',
        entityId: visitRecord.id,
        details: { appointmentId: appointment.id, passNumber },
        ipAddress: clientIp,
        userAgent,
      });

      const appointmentVehicles = await db
        .select()
        .from(vehicles)
        .where(eq(vehicles.appointmentId, appointment.id));

      return NextResponse.json(
        {
          ...visitRecord,
          totalVisitors: appointment.visitorCount,
          vehicleInfo: appointmentVehicles.map((v) => ({
            licensePlate: v.licensePlate,
            vehicleModel: v.vehicleModel || '',
          })),
        },
        { status: 201 }
      );
    }

    // Legacy fallback via visitors table
    if (!visitorIdCard && !visitorPhone) {
      return NextResponse.json({ error: 'Appointment ID, ID proof, or phone is required.' }, { status: 400 });
    }

    const visitorList = await db
      .select()
      .from(visitors)
      .where(or(eq(visitors.idCard, visitorIdCard || ''), eq(visitors.phone, visitorPhone || '')));

    if (visitorList.length === 0) {
      return NextResponse.json({ error: 'Visitor not found.' }, { status: 404 });
    }

    const visitor = visitorList[0];
    if (visitor.status === APPOINTMENT_STATUS.CHECKED_IN || visitor.status === 'checked_in') {
      return NextResponse.json({ error: 'Visitor is already checked in.' }, { status: 409 });
    }
    if (visitor.status !== APPOINTMENT_STATUS.APPROVED && visitor.status !== 'scheduled') {
      return NextResponse.json({ error: 'Visitor is not approved for check-in.' }, { status: 400 });
    }

    const now = new Date();
    const passNumber = `V${Date.now().toString().slice(-6)}${(visitor.phone || '').slice(-4)}`;
    const config = visitor.visitorType ? VISITOR_TYPE_CONFIG[visitor.visitorType] : VISITOR_TYPE_CONFIG.customer;

    const [visitRecord] = await db
      .insert(visitRecords)
      .values({
        visitorId: visitor.id,
        visitorName: visitor.name,
        visitorIdCard: visitor.idCard || '',
        visitorPhone: maskPhoneNumber(visitor.phone),
        appointmentId: null,
        visitorType: visitor.visitorType || 'customer',
        visitorCategory: visitor.visitorCategory || 'business',
        visitObject: visitor.visitObject,
        visitPurpose: visitor.visitPurpose,
        passNumber,
        passColor: config?.passColor || 'green',
        checkInTime: now,
        checkOutTime: null,
        checkedInByUserId: authResult.userId,
        checkedInByName: authResult.name,
        visitStatus: 'visiting',
        riskLevel: 'green',
        notes: visitor.notes,
      })
      .returning();

    await db
      .update(visitors)
      .set({ status: APPOINTMENT_STATUS.CHECKED_IN, updatedAt: now })
      .where(eq(visitors.id, visitor.id));

    return NextResponse.json(visitRecord, { status: 201 });
  } catch (error) {
    console.error('[API /api/visit-records] Check-in failed:', (error as Error).message);
    return NextResponse.json({ error: 'Check-in failed.' }, { status: 500 });
  }
}
