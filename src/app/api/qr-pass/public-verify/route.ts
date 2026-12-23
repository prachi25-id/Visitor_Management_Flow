import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { appointments, qrPasses } from '@/storage/database/shared/schema';
import { constantTimeHexEquals, hashQrToken, isPassExpired } from '@/lib/qr-pass';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const code = request.nextUrl.searchParams.get('code')?.trim() || '';
    const token = request.nextUrl.searchParams.get('token')?.trim() || '';

    if (!token) {
      return NextResponse.json({ valid: false, error: 'Pass token is required.' }, { status: 400 });
    }

    const tokenHash = hashQrToken(token);
    const passRows = await db
      .select()
      .from(qrPasses)
      .where(eq(qrPasses.tokenHash, tokenHash))
      .limit(1);

    if (passRows.length === 0) {
      return NextResponse.json({ valid: false, error: 'Invalid or unrecognized QR pass.' }, { status: 404 });
    }

    const pass = passRows[0];
    if (!constantTimeHexEquals(tokenHash, pass.tokenHash)) {
      return NextResponse.json({ valid: false, error: 'Invalid QR pass signature.' }, { status: 403 });
    }

    if (code && code !== pass.passCode) {
      return NextResponse.json({ valid: false, error: 'Pass code mismatch.' }, { status: 400 });
    }

    const aptRows = await db
      .select()
      .from(appointments)
      .where(eq(appointments.id, pass.appointmentId))
      .limit(1);

    if (aptRows.length === 0) {
      return NextResponse.json({ valid: false, error: 'Visitor registration not found.' }, { status: 404 });
    }

    const apt = aptRows[0];
    const expired = isPassExpired(new Date(pass.expiresAt));
    const effectiveStatus = pass.status === 'ACTIVE' && expired ? 'EXPIRED' : pass.status;

    return NextResponse.json({
      valid:
        effectiveStatus === 'ACTIVE' &&
        (apt.status === 'APPROVED' || apt.status === 'scheduled'),
      passCode: pass.passCode,
      passStatus: effectiveStatus,
      issuedAt: pass.issuedAt,
      validFrom: pass.validFrom,
      expiresAt: pass.expiresAt,
      usedAt: pass.usedAt,
      visitor: {
        visitorCode: apt.visitorCode,
        fullName: apt.visitorName,
        company: apt.company,
        department: apt.department,
        personToMeet: apt.visitObject,
        purposeOfVisit: apt.visitPurpose,
        visitDate: apt.appointmentDate,
        visitTime: apt.appointmentTime,
        appointmentStatus: apt.status,
        approvedBy: apt.deptApproverName,
        photoData: apt.visitorPhoto,
      },
    });
  } catch (error) {
    console.error('[API /api/qr-pass/public-verify] Error:', (error as Error).message);
    return NextResponse.json({ valid: false, error: 'Failed to verify visitor pass.' }, { status: 500 });
  }
}
