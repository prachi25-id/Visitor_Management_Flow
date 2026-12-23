import { NextRequest, NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import QRCode from 'qrcode';
import { db } from '@/lib/db';
import { appointments, qrPasses } from '@/storage/database/shared/schema';
import { requireAuth } from '@/lib/auth';
import { decryptQrToken, encodeQrPayload, isPassExpired } from '@/lib/qr-pass';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = requireAuth(request, ['admin', 'receptionist', 'security']);
    if (authResult instanceof NextResponse) return authResult;

    const { id } = await params;
    const isNumeric = /^\d+$/.test(id);

    const passRows = isNumeric
      ? await db
          .select()
          .from(qrPasses)
          .where(eq(qrPasses.appointmentId, Number(id)))
          .orderBy(desc(qrPasses.issuedAt))
          .limit(1)
      : await db
          .select()
          .from(qrPasses)
          .where(eq(qrPasses.passCode, id))
          .limit(1);

    if (passRows.length === 0) {
      return NextResponse.json({ error: 'QR visitor pass not found.' }, { status: 404 });
    }

    const pass = passRows[0];
    const aptRows = await db
      .select()
      .from(appointments)
      .where(eq(appointments.id, pass.appointmentId))
      .limit(1);

    if (aptRows.length === 0) {
      return NextResponse.json({ error: 'Associated visitor record not found.' }, { status: 404 });
    }

    const apt = aptRows[0];
    if (apt.status === 'REJECTED' || apt.status === 'rejected' || apt.status === 'PENDING_APPROVAL' || apt.status === 'pending') {
      return NextResponse.json(
        { error: 'Pass cannot be issued for unapproved or rejected visitors.' },
        { status: 400 }
      );
    }

    const rawToken = decryptQrToken(pass.encryptedToken);
    if (!rawToken) {
      return NextResponse.json({ error: 'Unable to reconstruct pass token.' }, { status: 500 });
    }

    const expired = isPassExpired(new Date(pass.expiresAt));
    const effectiveStatus = pass.status === 'ACTIVE' && expired ? 'EXPIRED' : pass.status;
    const qrPayload = encodeQrPayload(pass.passCode, rawToken, {
      visitorName: apt.visitorName,
      visitorCode: apt.visitorCode,
      company: apt.company,
      personToMeet: apt.visitObject,
      department: apt.department,
      purposeOfVisit: apt.visitPurpose,
      visitDate: apt.appointmentDate,
      visitTime: apt.appointmentTime,
      expiresAt: pass.expiresAt,
      approvedBy: apt.deptApproverName,
    });
    const qrDataUrl = await QRCode.toDataURL(qrPayload, {
      width: 360,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f172a', light: '#ffffff' },
    });

    return NextResponse.json({
      passCode: pass.passCode,
      status: effectiveStatus,
      issuedAt: pass.issuedAt,
      validFrom: pass.validFrom,
      expiresAt: pass.expiresAt,
      usedAt: pass.usedAt,
      qrDataUrl,
      qrPayload,
      visitor: {
        visitorCode: apt.visitorCode,
        fullName: apt.visitorName,
        company: apt.company,
        department: apt.department,
        personToMeet: apt.visitObject,
        purposeOfVisit: apt.visitPurpose,
        visitDate: apt.appointmentDate,
        visitTime: apt.appointmentTime,
        photoData: apt.visitorPhoto,
        approvedBy: apt.deptApproverName,
        approvedAt: apt.deptApprovalTime,
      },
    });
  } catch (error) {
    console.error('[API /api/qr-pass/[id]] Error:', (error as Error).message);
    return NextResponse.json({ error: 'Failed to retrieve QR visitor pass.' }, { status: 500 });
  }
}
