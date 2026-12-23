import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { NextRequest } from 'next/server';

const h = vi.hoisted(() => {
  let apt: any = {
    id: 10,
    visitorCode: 'IDQ20261220001',
    visitorId: 5,
    visitorName: 'Ananya Deshmukh',
    visitorPhone: '+919876543210',
    visitorIdCard: '****3210',
    company: 'Acme India',
    department: 'Engineering',
    visitObject: 'Aarav Sharma',
    visitPurpose: 'Review',
    appointmentDate: new Date('2026-12-20T00:00:00Z'),
    appointmentTime: '11:00',
    status: 'PENDING_APPROVAL',
  };
  let user: any = null;
  const insertedPasses: any[] = [];
  const updatedRows: any[] = [];

  const db = {
    select: vi.fn(() => ({
      from: vi.fn(() => ({
        where: vi.fn(() => ({
          limit: vi.fn(() => Promise.resolve(apt ? [apt] : [])),
        })),
      })),
    })),
    update: vi.fn(() => ({
      set: vi.fn((vals: any) => {
        updatedRows.push(vals);
        return {
          where: vi.fn(() => ({
            returning: vi.fn(() => Promise.resolve([{ ...apt, ...vals }])),
          })),
        };
      }),
    })),
    insert: vi.fn(() => ({
      values: vi.fn((vals: any) => {
        insertedPasses.push(vals);
        return {
          returning: vi.fn(() => Promise.resolve([{ id: 77, ...vals }])),
        };
      }),
    })),
  };

  return {
    db,
    insertedPasses,
    updatedRows,
    setApt: (a: any) => {
      apt = a;
    },
    setUser: (u: any) => {
      user = u;
    },
    parseToken: vi.fn((_tok?: string) => user),
  };
});

vi.mock('@/lib/db', () => ({ db: h.db }));
vi.mock('@/lib/blacklist', () => ({ checkBlacklist: vi.fn(async () => null) }));
vi.mock('@/lib/audit', () => ({ recordAuditLog: vi.fn(async () => {}) }));
vi.mock('qrcode', () => ({ default: { toDataURL: vi.fn(async () => 'data:image/png;base64,QR') } }));
vi.mock('@/lib/auth', async (importOriginal) => {
  const orig = (await importOriginal()) as any;
  return {
    ...orig,
    parseToken: h.parseToken,
    requireAuth: (req: any, allowed: string[]) => {
      const { NextResponse } = require('next/server');
      const tok = req.cookies.get('auth-token')?.value;
      if (!tok) return NextResponse.json({ error: 'Auth required' }, { status: 401 });
      const u = h.parseToken(tok);
      if (!u) return NextResponse.json({ error: 'Expired' }, { status: 401 });
      if (!allowed.includes(u.role)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      return u;
    },
  };
});

const { POST: approvePost } = await import('@/app/api/appointments/approve/route');
const { POST: rejectPost } = await import('@/app/api/appointments/reject/route');

function makeReq(body: unknown, token?: string) {
  return {
    json: async () => body,
    cookies: { get: (k: string) => (k === 'auth-token' && token ? { value: token } : undefined) },
    headers: { get: () => null },
  } as unknown as NextRequest;
}

describe('Receptionist Approval & Rejection + QR Pass Issuance', () => {
  beforeEach(() => {
    h.insertedPasses.length = 0;
    h.updatedRows.length = 0;
    h.setUser({ userId: 2, username: 'receptionist', name: 'Front Desk', role: 'receptionist', mustChangePassword: false });
    h.setApt({
      id: 10,
      visitorCode: 'IDQ20261220001',
      visitorId: 5,
      visitorName: 'Ananya Deshmukh',
      visitorPhone: '+919876543210',
      visitorIdCard: '****3210',
      appointmentDate: new Date('2026-12-20T00:00:00Z'),
      status: 'PENDING_APPROVAL',
    });
  });

  it('allows receptionist to approve visitor and generates hashed QR pass', async () => {
    const res = await approvePost(makeReq({ appointmentId: 10, approvalNotes: 'ID verified' }, 'tok'));
    const data = (await res.json()) as any;
    expect(res.status).toBe(200);
    expect(data.success).toBe(true);
    expect(h.updatedRows[0].status).toBe('APPROVED');
    expect(h.insertedPasses.length).toBe(1);
    expect(h.insertedPasses[0].tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(data.qrPass.passCode).toContain('IDQ-');
  });

  it('blocks security guard from approving visitors (403)', async () => {
    h.setUser({ userId: 3, username: 'security', name: 'Guard', role: 'security', mustChangePassword: false });
    const res = await approvePost(makeReq({ appointmentId: 10 }, 'tok'));
    expect(res.status).toBe(403);
    expect(h.insertedPasses.length).toBe(0);
  });

  it('rejects visitor with reason and does NOT generate QR pass', async () => {
    const res = await rejectPost(makeReq({ appointmentId: 10, rejectReason: 'Host unavailable' }, 'tok'));
    const data = (await res.json()) as any;
    expect(res.status).toBe(200);
    expect(data.success).toBe(true);
    expect(h.updatedRows[0].status).toBe('REJECTED');
    expect(h.updatedRows[0].rejectionReason).toBe('Host unavailable');
    expect(h.insertedPasses.length).toBe(0);
  });

  it('requires rejection reason when rejecting', async () => {
    const res = await rejectPost(makeReq({ appointmentId: 10 }, 'tok'));
    expect(res.status).toBe(400);
  });
});
