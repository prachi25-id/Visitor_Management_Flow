import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { appointments, qrPasses } from '@/storage/database/shared/schema';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { requireAuth } from '@/lib/auth';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(request: NextRequest) {
  try {
    const authResult = requireAuth(request, ['admin', 'receptionist', 'employee']);
    if (authResult instanceof NextResponse) return authResult;

    const statusParam = request.nextUrl.searchParams.get('status')?.trim().toUpperCase() || 'PENDING_APPROVAL';
    const search = request.nextUrl.searchParams.get('q')?.trim().toLowerCase() || '';

    const conditions = [];

    if (authResult.role === 'employee') {
      conditions.push(eq(appointments.visitObject, authResult.name));
      conditions.push(inArray(appointments.status, ['PENDING_APPROVAL', 'pending']));
    } else {
      if (statusParam === 'PENDING_APPROVAL') {
        conditions.push(inArray(appointments.status, ['PENDING_APPROVAL', 'pending']));
      } else if (statusParam === 'APPROVED') {
        conditions.push(inArray(appointments.status, ['APPROVED', 'scheduled', 'CHECKED_IN', 'checked_in', 'CHECKED_OUT', 'checked_out']));
      } else if (statusParam === 'REJECTED') {
        conditions.push(inArray(appointments.status, ['REJECTED', 'rejected']));
      }
      // 'ALL' -> no status filter
    }

    const rows = conditions.length > 0
      ? await db.select().from(appointments).where(and(...conditions)).orderBy(desc(appointments.createdAt))
      : await db.select().from(appointments).orderBy(desc(appointments.createdAt));

    const filtered = search
      ? rows.filter(
          (r) =>
            r.visitorName.toLowerCase().includes(search) ||
            (r.company && r.company.toLowerCase().includes(search)) ||
            r.visitorPhone.toLowerCase().includes(search) ||
            r.visitObject.toLowerCase().includes(search) ||
            (r.department && r.department.toLowerCase().includes(search)) ||
            (r.visitorCode && r.visitorCode.toLowerCase().includes(search))
        )
      : rows;

    const appointmentIds = filtered.map((r) => r.id);
    const passes =
      appointmentIds.length > 0
        ? await db.select().from(qrPasses).where(inArray(qrPasses.appointmentId, appointmentIds))
        : [];

    const passByAppointment = new Map<number, (typeof passes)[number]>();
    for (const p of passes) {
      passByAppointment.set(p.appointmentId, p);
    }

    const result = filtered.map((apt) => {
      const pass = passByAppointment.get(apt.id);
      const { statusLookupTokenHash: _h, ...safeApt } = apt;
      return {
        ...safeApt,
        qrPass: pass
          ? {
              id: pass.id,
              passCode: pass.passCode,
              status: pass.status,
              issuedAt: pass.issuedAt,
              validFrom: pass.validFrom,
              expiresAt: pass.expiresAt,
            }
          : null,
      };
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error('[API /api/appointments/pending] Error:', (error as Error).message);
    return NextResponse.json({ error: 'Failed to load visitor requests.' }, { status: 500 });
  }
}
