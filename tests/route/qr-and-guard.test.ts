import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { NextRequest } from 'next/server';
import { generateQrToken, encodeQrPayload } from '@/lib/qr-pass';

const h = vi.hoisted(() => {
  let passRow: any = null;
  let aptRow: any = null;
  let visitRecordRow: any = null;
  let user: any = null;
  let claimEmpty = false;

  const db = {
    select: vi.fn(() => ({
      from: vi.fn((table: any) => ({
        where: vi.fn(() => {
          const rows =
            table === 'qrPasses'
              ? passRow
                ? [passRow]
                : []
              : table === 'appointments'
                ? aptRow
                  ? [aptRow]
                  : []
                : visitRecordRow
                  ? [visitRecordRow]
                  : [];
          const p: any = Promise.resolve(rows);
          p.limit = vi.fn(() => Promise.resolve(rows));
          p.orderBy = vi.fn(() => Promise.resolve(rows));
          return p;
        }),
      })),
    })),
    update: vi.fn(() => ({
      set: vi.fn(() => ({
        where: vi.fn(() => ({
          returning: vi.fn(() => Promise.resolve(claimEmpty ? [] : [{ id: 1 }])),
        })),
      })),
    })),
    insert: vi.fn(() => ({
      values: vi.fn((vals: any) => ({
        returning: vi.fn(() => Promise.resolve([{ id: 50, ...vals }])),
      })),
    })),
  };

  return {
    db,
    setPassRow: (p: any) => {
      passRow = p;
    },
    setAptRow: (a: any) => {
      aptRow = a;
    },
    setVisitRecordRow: (v: any) => {
      visitRecordRow = v;
    },
    setUser: (u: any) => {
      user = u;
    },
    setClaimEmpty: (b: boolean) => {
      claimEmpty = b;
    },
    getUser: () => user,
  };
});

vi.mock('@/lib/db', () => ({ db: h.db }));
vi.mock('@/lib/blacklist', () => ({ checkBlacklist: vi.fn(async () => null) }));
vi.mock('@/lib/audit', () => ({ recordAuditLog: vi.fn(async () => {}) }));
vi.mock('@/storage/database/shared/schema', async (importOriginal) => {
  const orig = (await importOriginal()) as any;
  return {
    ...orig,
    qrPasses: 'qrPasses',
    appointments: 'appointments',
    visitRecords: 'visitRecords',
    visitors: 'visitors',
  };
});
vi.mock('@/lib/auth', async (importOriginal) => {
  const orig = (await importOriginal()) as any;
  return {
    ...orig,
    requireAuth: (_req: any, allowed: string[]) => {
      const { NextResponse } = require('next/server');
      const u = h.getUser();
      if (!u) return NextResponse.json({ error: 'Auth required' }, { status: 401 });
      if (!allowed.includes(u.role)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      return u;
    },
  };
});

const { POST: verifyQrPost } = await import('@/app/api/qr-pass/verify/route');
const { POST: checkoutPost } = await import('@/app/api/visit-records/checkout/route');

function makeReq(body: unknown) {
  return {
    json: async () => body,
    cookies: { get: () => ({ value: 'tok' }) },
    headers: { get: () => null },
  } as unknown as NextRequest;
}

describe('QR Pass Verification & Guard Check-In / Check-Out', () => {
  const { rawToken, tokenHash, encryptedToken } = generateQrToken();
  const passCode = 'IDQ-20261220-0010-ABCD';
  const qrData = encodeQrPayload(passCode, rawToken);

  beforeEach(() => {
    h.setClaimEmpty(false);
    h.setUser({ userId: 3, username: 'security', name: 'Guard', role: 'security' });
    h.setPassRow({
      id: 1,
      passCode,
      appointmentId: 10,
      tokenHash,
      encryptedToken,
      status: 'ACTIVE',
      validFrom: new Date(Date.now() - 60_000),
      expiresAt: new Date(Date.now() + 3600_000),
    });
    h.setAptRow({
      id: 10,
      visitorCode: 'IDQ20261220001',
      visitorId: 5,
      visitorName: 'Ananya Deshmukh',
      visitorPhone: '+919876543210',
      visitorIdCard: '****3210',
      company: 'Acme',
      department: 'Engineering',
      visitObject: 'Aarav Sharma',
      visitPurpose: 'Meeting',
      appointmentDate: new Date(),
      appointmentTime: '11:00',
      status: 'APPROVED',
      visitorType: 'customer',
      visitorCategory: 'business',
    });
    h.setVisitRecordRow(null);
  });

  it('checks in valid approved QR pass', async () => {
    const res = await verifyQrPost(makeReq({ qrData, action: 'checkin' }));
    const data = (await res.json()) as any;
    expect(res.status).toBe(200);
    expect(data.valid).toBe(true);
    expect(data.checkedIn).toBe(true);
  });

  it('rejects invalid / unknown QR pass', async () => {
    h.setPassRow(null);
    const res = await verifyQrPost(makeReq({ qrData, action: 'checkin' }));
    expect(res.status).toBe(404);
  });

  it('rejects expired QR pass', async () => {
    h.setPassRow({
      id: 1,
      passCode,
      appointmentId: 10,
      tokenHash,
      encryptedToken,
      status: 'ACTIVE',
      validFrom: new Date(Date.now() - 7200_000),
      expiresAt: new Date(Date.now() - 60_000),
    });
    const res = await verifyQrPost(makeReq({ qrData, action: 'checkin' }));
    const data = (await res.json()) as any;
    expect(res.status).toBe(400);
    expect(data.errorCode).toBe('PASS_EXPIRED');
  });

  it('rejects QR pass for rejected visitor', async () => {
    h.setAptRow({ id: 10, status: 'REJECTED' });
    const res = await verifyQrPost(makeReq({ qrData, action: 'checkin' }));
    const data = (await res.json()) as any;
    expect(res.status).toBe(403);
    expect(data.errorCode).toBe('VISITOR_REJECTED');
  });

  it('prevents duplicate check-in when pass is already USED', async () => {
    h.setPassRow({
      id: 1,
      passCode,
      appointmentId: 10,
      tokenHash,
      encryptedToken,
      status: 'USED',
      validFrom: new Date(Date.now() - 60_000),
      expiresAt: new Date(Date.now() + 3600_000),
    });
    const res = await verifyQrPost(makeReq({ qrData, action: 'checkin' }));
    expect(res.status).toBe(409);
  });

  it('prevents check-out when visitor has not checked in', async () => {
    h.setVisitRecordRow(null);
    const res = await checkoutPost(makeReq({ appointmentId: 10 }));
    expect(res.status).toBe(400);
  });

  it('completes check-out for checked-in visitor', async () => {
    h.setVisitRecordRow({
      id: 50,
      appointmentId: 10,
      passNumber: passCode,
      checkInTime: new Date(),
      checkOutTime: null,
      visitStatus: 'visiting',
    });
    const res = await checkoutPost(makeReq({ visitRecordId: 50 }));
    expect(res.status).toBe(200);
  });

  it('blocks receptionist from guard QR check-in (403)', async () => {
    h.setUser({ userId: 2, username: 'receptionist', name: 'Reception', role: 'receptionist' });
    const res = await verifyQrPost(makeReq({ qrData, action: 'checkin' }));
    expect(res.status).toBe(403);
  });
});
