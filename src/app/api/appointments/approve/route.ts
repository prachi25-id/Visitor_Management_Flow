import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import QRCode from 'qrcode';
import { db } from '@/lib/db';
import {
  appointments,
  visitors,
  qrPasses,
  systemSettings,
  SYSTEM_SETTING_KEYS,
  APPOINTMENT_STATUS,
} from '@/storage/database/shared/schema';
import { requireAuth } from '@/lib/auth';
import { checkBlacklist } from '@/lib/blacklist';
import { generatePassCode, generateQrToken, encodeQrPayload } from '@/lib/qr-pass';
import { recordAuditLog } from '@/lib/audit';
import { getClientIp } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    // Only ADMIN and RECEPTIONIST can approve visitors (Guards cannot approve)
    const authResult = requireAuth(request, ['admin', 'receptionist']);
    if (authResult instanceof NextResponse) return authResult;

    const body = await request.json().catch(() => null);
    const appointmentId = Number(body?.appointmentId);
    const approvalNotes = typeof body?.approvalNotes === 'string' ? body.approvalNotes.trim() : '';

    if (!appointmentId || Number.isNaN(appointmentId)) {
      return NextResponse.json({ error: 'Valid appointmentId is required.' }, { status: 400 });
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
        { error: `Cannot approve registration in status "${appointment.status}".` },
        { status: 400 }
      );
    }

    if (appointment.visitorIdCard) {
      const blacklisted = await checkBlacklist(appointment.visitorIdCard);
      if (blacklisted) {
        return NextResponse.json(
          { error: 'Visitor is on the security blacklist and cannot be approved.', blacklisted: true },
          { status: 403 }
        );
      }
    }

    // Read configurable pass validity hours
    let expiryHours = Number(process.env.QR_PASS_EXPIRY_HOURS || 12);
    try {
      const settings = await db
        .select()
        .from(systemSettings)
        .where(eq(systemSettings.key, SYSTEM_SETTING_KEYS.QR_PASS_EXPIRY_HOURS))
        .limit(1);
      if (settings.length > 0) {
        const parsed = Number(settings[0].value);
        if (Number.isFinite(parsed) && parsed > 0 && parsed <= 168) {
          expiryHours = parsed;
        }
      }
    } catch {
      // fallback to default expiryHours
    }

    const now = new Date();
    const appointmentDayEnd = new Date(
      Math.max(
        now.getTime(),
        new Date(appointment.appointmentDate).getTime() + 24 * 60 * 60 * 1000
      )
    );
    const expiresAt = new Date(Math.min(appointmentDayEnd.getTime(), now.getTime() + expiryHours * 3600_000));
    const finalExpiresAt =
      expiresAt.getTime() <= now.getTime()
        ? new Date(now.getTime() + expiryHours * 3600_000)
        : expiresAt;

    const updated = await db
      .update(appointments)
      .set({
        status: APPOINTMENT_STATUS.APPROVED,
        approvedByUserId: authResult.userId,
        approvedByRole: authResult.role,
        deptApproverId: authResult.username,
        deptApproverName: authResult.name,
        deptApprovalTime: now,
        deptApprovalNotes: approvalNotes || 'Approved by Reception',
        updatedAt: now,
      })
      .where(eq(appointments.id, appointmentId))
      .returning();

    if (appointment.visitorId) {
      await db
        .update(visitors)
        .set({ status: APPOINTMENT_STATUS.APPROVED, updatedAt: now })
        .where(eq(visitors.id, appointment.visitorId));
    }

    // Generate cryptographically secure QR pass ONLY after approval
    const passCode = generatePassCode(appointment.id);
    const { rawToken, tokenHash, encryptedToken } = generateQrToken();

    const [createdPass] = await db
      .insert(qrPasses)
      .values({
        passCode,
        appointmentId: appointment.id,
        visitorId: appointment.visitorId ?? null,
        tokenHash,
        encryptedToken,
        status: 'ACTIVE',
        issuedByUserId: authResult.userId,
        issuedByName: authResult.name,
        issuedAt: now,
        validFrom: now,
        expiresAt: finalExpiresAt,
      })
      .returning();

    // Encode readable visitor pass details + cryptographic passCode/token for instant scanner display & gate verification
    const qrPayload = encodeQrPayload(passCode, rawToken, {
      visitorName: appointment.visitorName,
      visitorCode: appointment.visitorCode,
      company: appointment.company,
      personToMeet: appointment.visitObject,
      department: appointment.department,
      purposeOfVisit: appointment.visitPurpose,
      visitDate: appointment.appointmentDate,
      visitTime: appointment.appointmentTime,
      expiresAt: finalExpiresAt,
      approvedBy: authResult.name,
    });
    const qrDataUrl = await QRCode.toDataURL(qrPayload, {
      width: 360,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f172a', light: '#ffffff' },
    });

    const clientIp = getClientIp(request.headers);
    const userAgent = request.headers.get('user-agent');
    await recordAuditLog({
      actorUserId: authResult.userId,
      actorUsername: authResult.username,
      actorRole: authResult.role,
      action: 'VISITOR_APPROVE',
      entityType: 'appointment',
      entityId: appointment.id,
      details: {
        visitorCode: appointment.visitorCode,
        passCode,
        expiresAt: finalExpiresAt.toISOString(),
      },
      ipAddress: clientIp,
      userAgent,
    });

    return NextResponse.json({
      success: true,
      appointment: updated[0],
      qrPass: {
        id: createdPass.id,
        passCode: createdPass.passCode,
        status: createdPass.status,
        issuedAt: createdPass.issuedAt,
        validFrom: createdPass.validFrom,
        expiresAt: createdPass.expiresAt,
        qrDataUrl,
      },
      message: 'Visitor approved and secure QR pass generated.',
    });
  } catch (error) {
    console.error('[API /api/appointments/approve] Error:', (error as Error).message);
    return NextResponse.json({ error: 'Failed to approve visitor.' }, { status: 500 });
  }
}
