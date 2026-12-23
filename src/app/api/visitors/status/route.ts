import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { eq, desc } from 'drizzle-orm';
import QRCode from 'qrcode';
import { db } from '@/lib/db';
import { appointments, qrPasses } from '@/storage/database/shared/schema';
import { decryptQrToken, encodeQrPayload, isPassExpired } from '@/lib/qr-pass';
import { maskPhoneNumber } from '@/lib/phone';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const code = request.nextUrl.searchParams.get('code')?.trim();
    const token = request.nextUrl.searchParams.get('token')?.trim();

    if (!code || !token) {
      return NextResponse.json(
        { error: 'Visitor reference code and status lookup token are required.' },
        { status: 400 }
      );
    }

    const rows = await db
      .select()
      .from(appointments)
      .where(eq(appointments.visitorCode, code))
      .limit(1);

    if (rows.length === 0) {
      return NextResponse.json({ error: 'Registration not found.' }, { status: 404 });
    }

    const apt = rows[0];
    const providedHash = crypto.createHash('sha256').update(token).digest('hex');

    if (
      !apt.statusLookupTokenHash ||
      providedHash.length !== apt.statusLookupTokenHash.length ||
      !crypto.timingSafeEqual(
        Buffer.from(providedHash, 'utf8'),
        Buffer.from(apt.statusLookupTokenHash, 'utf8')
      )
    ) {
      return NextResponse.json({ error: 'Invalid status lookup token.' }, { status: 403 });
    }

    let qrPassData: {
      passCode: string;
      status: string;
      issuedAt: string;
      validFrom: string;
      expiresAt: string;
      qrDataUrl: string;
    } | null = null;

    if (
      apt.status === 'APPROVED' ||
      apt.status === 'CHECKED_IN' ||
      apt.status === 'CHECKED_OUT' ||
      apt.status === 'scheduled'
    ) {
      const passes = await db
        .select()
        .from(qrPasses)
        .where(eq(qrPasses.appointmentId, apt.id))
        .orderBy(desc(qrPasses.issuedAt))
        .limit(1);

      if (passes.length > 0) {
        const pass = passes[0];
        const rawToken = decryptQrToken(pass.encryptedToken);
        const expired = isPassExpired(new Date(pass.expiresAt));
        const effectiveStatus = pass.status === 'ACTIVE' && expired ? 'EXPIRED' : pass.status;

        if (rawToken) {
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

          qrPassData = {
            passCode: pass.passCode,
            status: effectiveStatus,
            issuedAt: new Date(pass.issuedAt).toISOString(),
            validFrom: new Date(pass.validFrom).toISOString(),
            expiresAt: new Date(pass.expiresAt).toISOString(),
            qrDataUrl,
          };
        }
      }
    }

    return NextResponse.json({
      visitorCode: apt.visitorCode,
      visitorName: apt.visitorName,
      maskedPhone: maskPhoneNumber(apt.visitorPhone),
      company: apt.company,
      department: apt.department,
      personToMeet: apt.visitObject,
      purposeOfVisit: apt.visitPurpose,
      appointmentDate: new Date(apt.appointmentDate).toISOString(),
      appointmentTime: apt.appointmentTime,
      status: apt.status,
      rejectionReason: apt.rejectionReason || apt.deptApprovalNotes || null,
      approvedAt: apt.deptApprovalTime ? new Date(apt.deptApprovalTime).toISOString() : null,
      approvedBy: apt.deptApproverName || null,
      qrPass: qrPassData,
    });
  } catch (error) {
    console.error('[API /api/visitors/status] Error:', (error as Error).message);
    return NextResponse.json({ error: 'Unable to retrieve registration status.' }, { status: 500 });
  }
}
