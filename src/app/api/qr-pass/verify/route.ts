import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import {
  appointments,
  qrPasses,
  visitRecords,
  visitors,
  VISITOR_TYPE_CONFIG,
  APPOINTMENT_STATUS,
} from '@/storage/database/shared/schema';
import { requireAuth } from '@/lib/auth';
import { checkBlacklist } from '@/lib/blacklist';
import {
  constantTimeHexEquals,
  hashQrToken,
  isPassExpired,
  parseQrPayload,
} from '@/lib/qr-pass';
import { recordAuditLog } from '@/lib/audit';
import { getClientIp } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const clientIp = getClientIp(request.headers);
  const userAgent = request.headers.get('user-agent');

  try {
    const authResult = requireAuth(request, ['admin', 'security']);
    if (authResult instanceof NextResponse) return authResult;

    const body = await request.json().catch(() => null);
    const qrData = typeof body?.qrData === 'string' ? body.qrData.trim() : '';
    const action = body?.action === 'inspect' ? 'inspect' : 'checkin';

    if (!qrData) {
      return NextResponse.json(
        { valid: false, errorCode: 'INVALID_PASS', error: 'QR pass data is required.' },
        { status: 400 }
      );
    }

    const parsed = parseQrPayload(qrData);
    if (!parsed) {
      return NextResponse.json(
        { valid: false, errorCode: 'INVALID_PASS', error: 'Malformed or unrecognized QR pass.' },
        { status: 400 }
      );
    }

    const tokenHash = hashQrToken(parsed.rawToken);
    const passRows = await db
      .select()
      .from(qrPasses)
      .where(eq(qrPasses.tokenHash, tokenHash))
      .limit(1);

    if (passRows.length === 0) {
      await recordAuditLog({
        actorUserId: authResult.userId,
        actorUsername: authResult.username,
        actorRole: authResult.role,
        action: 'QR_PASS_INVALID',
        entityType: 'qr_pass',
        entityId: parsed.passCode || 'unknown',
        ipAddress: clientIp,
        userAgent,
      });
      return NextResponse.json(
        { valid: false, errorCode: 'INVALID_PASS', error: 'Invalid QR pass. Token not recognized.' },
        { status: 404 }
      );
    }

    const pass = passRows[0];
    if (!constantTimeHexEquals(tokenHash, pass.tokenHash)) {
      return NextResponse.json(
        { valid: false, errorCode: 'INVALID_PASS', error: 'Invalid QR pass signature.' },
        { status: 403 }
      );
    }

    if (parsed.passCode && parsed.passCode !== pass.passCode) {
      return NextResponse.json(
        { valid: false, errorCode: 'INVALID_PASS', error: 'QR pass code mismatch.' },
        { status: 400 }
      );
    }

    const aptRows = await db
      .select()
      .from(appointments)
      .where(eq(appointments.id, pass.appointmentId))
      .limit(1);

    if (aptRows.length === 0) {
      return NextResponse.json(
        { valid: false, errorCode: 'INVALID_PASS', error: 'Associated visitor registration not found.' },
        { status: 404 }
      );
    }

    const apt = aptRows[0];

    // Check appointment approval status
    if (apt.status === APPOINTMENT_STATUS.REJECTED || apt.status === 'rejected') {
      return NextResponse.json(
        { valid: false, errorCode: 'VISITOR_REJECTED', error: 'This visitor registration was rejected.' },
        { status: 403 }
      );
    }

    if (apt.status === APPOINTMENT_STATUS.PENDING_APPROVAL || apt.status === 'pending') {
      return NextResponse.json(
        { valid: false, errorCode: 'NOT_APPROVED', error: 'Visitor registration has not been approved yet.' },
        { status: 403 }
      );
    }

    if (apt.status === APPOINTMENT_STATUS.CANCELLED || apt.status === 'cancelled') {
      return NextResponse.json(
        { valid: false, errorCode: 'CANCELLED', error: 'This visit registration has been cancelled.' },
        { status: 400 }
      );
    }

    // Check pass lifecycle status
    if (pass.status === 'REVOKED') {
      return NextResponse.json(
        { valid: false, errorCode: 'PASS_REVOKED', error: 'This QR pass has been revoked.' },
        { status: 403 }
      );
    }

    if (
      pass.status === 'USED' ||
      apt.status === APPOINTMENT_STATUS.CHECKED_IN ||
      apt.status === 'checked_in'
    ) {
      return NextResponse.json(
        {
          valid: false,
          errorCode: 'ALREADY_USED',
          error: 'This QR pass has already been used for check-in. Duplicate entry is not permitted.',
        },
        { status: 409 }
      );
    }

    if (apt.status === APPOINTMENT_STATUS.CHECKED_OUT || apt.status === 'checked_out') {
      return NextResponse.json(
        {
          valid: false,
          errorCode: 'VISIT_COMPLETED',
          error: 'This visit is already completed and checked out.',
        },
        { status: 409 }
      );
    }

    const now = new Date();
    if (pass.status === 'EXPIRED' || isPassExpired(new Date(pass.expiresAt), now)) {
      if (pass.status === 'ACTIVE') {
        await db
          .update(qrPasses)
          .set({ status: 'EXPIRED', updatedAt: now })
          .where(eq(qrPasses.id, pass.id));
      }
      return NextResponse.json(
        { valid: false, errorCode: 'PASS_EXPIRED', error: 'This QR visitor pass has expired.' },
        { status: 400 }
      );
    }

    if (apt.visitorIdCard) {
      const blacklisted = await checkBlacklist(apt.visitorIdCard);
      if (blacklisted) {
        return NextResponse.json(
          {
            valid: false,
            errorCode: 'BLACKLISTED',
            error: 'Entry denied: visitor is on the security blacklist.',
          },
          { status: 403 }
        );
      }
    }

    const visitorSummary = {
      appointmentId: apt.id,
      visitorCode: apt.visitorCode,
      fullName: apt.visitorName,
      company: apt.company,
      department: apt.department,
      personToMeet: apt.visitObject,
      purposeOfVisit: apt.visitPurpose,
      visitDate: apt.appointmentDate,
      visitTime: apt.appointmentTime,
      photoData: apt.visitorPhoto,
      passCode: pass.passCode,
      validFrom: pass.validFrom,
      expiresAt: pass.expiresAt,
      status: apt.status,
    };

    if (action === 'inspect') {
      return NextResponse.json({
        valid: true,
        checkedIn: false,
        visitorSummary,
        message: 'Valid approved QR pass verified.',
      });
    }

    // Atomic single-use transition: ACTIVE -> USED
    const claimedPass = await db
      .update(qrPasses)
      .set({
        status: 'USED',
        usedAt: now,
        usedByGuardId: authResult.userId,
        updatedAt: now,
      })
      .where(and(eq(qrPasses.id, pass.id), eq(qrPasses.status, 'ACTIVE')))
      .returning();

    if (claimedPass.length === 0) {
      return NextResponse.json(
        {
          valid: false,
          errorCode: 'ALREADY_USED',
          error: 'QR pass was already claimed by another check-in.',
        },
        { status: 409 }
      );
    }

    const config = apt.visitorType ? VISITOR_TYPE_CONFIG[apt.visitorType] : VISITOR_TYPE_CONFIG.customer;

    const [visitRecord] = await db
      .insert(visitRecords)
      .values({
        visitorId: apt.visitorId || 0,
        visitorName: apt.visitorName,
        visitorIdCard: apt.visitorIdCard || '',
        visitorPhone: apt.visitorPhone,
        appointmentId: apt.id,
        qrPassId: pass.id,
        visitorType: apt.visitorType || 'customer',
        visitorCategory: apt.visitorCategory || 'business',
        visitObject: apt.visitObject,
        visitPurpose: apt.visitPurpose,
        passNumber: pass.passCode,
        passColor: config?.passColor || 'green',
        checkInTime: now,
        checkOutTime: null,
        checkedInByUserId: authResult.userId,
        checkedInByName: authResult.name,
        visitStatus: 'visiting',
        riskLevel: 'green',
        notes: `Checked in via QR Pass (${pass.passCode})`,
      })
      .returning();

    await db
      .update(qrPasses)
      .set({ visitRecordId: visitRecord.id, updatedAt: now })
      .where(eq(qrPasses.id, pass.id));

    await db
      .update(appointments)
      .set({ status: APPOINTMENT_STATUS.CHECKED_IN, updatedAt: now })
      .where(eq(appointments.id, apt.id));

    if (apt.visitorId) {
      await db
        .update(visitors)
        .set({ status: APPOINTMENT_STATUS.CHECKED_IN, updatedAt: now })
        .where(eq(visitors.id, apt.visitorId));
    }

    await recordAuditLog({
      actorUserId: authResult.userId,
      actorUsername: authResult.username,
      actorRole: authResult.role,
      action: 'GUARD_CHECK_IN',
      entityType: 'visit_record',
      entityId: visitRecord.id,
      details: {
        appointmentId: apt.id,
        visitorCode: apt.visitorCode,
        passCode: pass.passCode,
      },
      ipAddress: clientIp,
      userAgent,
    });

    return NextResponse.json({
      valid: true,
      checkedIn: true,
      passCode: pass.passCode,
      visitRecord,
      visitorSummary: { ...visitorSummary, status: APPOINTMENT_STATUS.CHECKED_IN },
      message: `${apt.visitorName} checked in successfully.`,
    });
  } catch (error) {
    console.error('[API /api/qr-pass/verify] Error:', (error as Error).message);
    return NextResponse.json({ valid: false, error: 'Failed to verify QR pass.' }, { status: 500 });
  }
}
