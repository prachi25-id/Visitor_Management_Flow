import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { NextRequest } from 'next/server';

const h = vi.hoisted(() => {
  let appointment: { id: number; status: string; visitObject: string; visitorId?: number } = {
    id: 1,
    status: 'PENDING_APPROVAL',
    visitObject: 'Aarav Sharma',
    visitorId: 10,
  };
  let user: { userId: number; role: string; name: string; username: string; mustChangePassword: boolean } | null = null;
  let returnEmpty = false;
  const updated: Record<string, unknown>[] = [];

  const db = {
    select: vi.fn(() => ({
      from: vi.fn(() => ({
        where: vi.fn(() => ({
          limit: vi.fn(() => Promise.resolve(returnEmpty ? [] : [appointment])),
        })),
      })),
    })),
    update: vi.fn(() => ({
      set: vi.fn((vals: Record<string, unknown>) => {
        updated.push(vals);
        return {
          where: vi.fn(() => ({
            returning: vi.fn(() => Promise.resolve([{ ...appointment, ...vals }])),
          })),
        };
      }),
    })),
  };

  const parseToken = vi.fn((_tok?: string) => user);

  return {
    db,
    updated,
    parseToken,
    setAppointment: (a: typeof appointment) => {
      appointment = a;
    },
    setUser: (u: typeof user) => {
      user = u;
    },
    setReturnEmpty: (v: boolean) => {
      returnEmpty = v;
    },
  };
});

vi.mock('@/lib/db', () => ({ db: h.db }));
vi.mock('@/lib/audit', () => ({ recordAuditLog: vi.fn(async () => {}) }));
vi.mock('@/lib/auth', async (importOriginal) => {
  const orig = (await importOriginal()) as Record<string, unknown>;
  return {
    ...orig,
    parseToken: h.parseToken,
    requireAuth: (req: NextRequest, allowed: string[]) => {
      const { NextResponse } = require('next/server');
      const tok = req.cookies.get('auth-token')?.value;
      if (!tok) return NextResponse.json({ error: 'Auth required' }, { status: 401 });
      const u = h.parseToken(tok);
      if (!u) return NextResponse.json({ error: 'Session expired' }, { status: 401 });
      if (!allowed.includes(u.role)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      return u;
    },
  };
});

const { POST } = await import('@/app/api/appointments/reject/route');

function makeRequest(body: unknown, token?: string) {
  return {
    json: async () => body,
    cookies: {
      get: (k: string) => (k === 'auth-token' && token ? { value: token } : undefined),
    },
    headers: { get: () => null },
  } as unknown as NextRequest;
}

describe('POST /api/appointments/reject — Receptionist/Admin Rejection Flow', () => {
  beforeEach(() => {
    h.updated.length = 0;
    h.setReturnEmpty(false);
    h.setAppointment({ id: 1, status: 'PENDING_APPROVAL', visitObject: 'Aarav Sharma', visitorId: 10 });
    h.setUser(null);
  });

  it('rejects unauthenticated requests with 401', async () => {
    const res = await POST(makeRequest({ appointmentId: 1, rejectReason: 'No host' }));
    expect(res.status).toBe(401);
  });

  it('rejects expired tokens with 401', async () => {
    h.setUser(null);
    const res = await POST(makeRequest({ appointmentId: 1, rejectReason: 'No host' }, 'expired-token'));
    expect(res.status).toBe(401);
  });

  it('returns 404 when registration does not exist', async () => {
    h.setUser({ userId: 1, role: 'admin', name: 'Admin', username: 'admin', mustChangePassword: false });
    h.setReturnEmpty(true);
    const res = await POST(makeRequest({ appointmentId: 999, rejectReason: 'Not found' }, 'tok'));
    expect(res.status).toBe(404);
  });

  it('returns 400 when status is not PENDING_APPROVAL', async () => {
    h.setUser({ userId: 1, role: 'admin', name: 'Admin', username: 'admin', mustChangePassword: false });
    h.setAppointment({ id: 1, status: 'APPROVED', visitObject: 'Aarav Sharma' });
    const res = await POST(makeRequest({ appointmentId: 1, rejectReason: 'Late' }, 'tok'));
    expect(res.status).toBe(400);
  });

  it('returns 403 when security guard attempts to reject', async () => {
    h.setUser({ userId: 3, role: 'security', name: 'Guard', username: 'security', mustChangePassword: false });
    const res = await POST(makeRequest({ appointmentId: 1, rejectReason: 'Test' }, 'tok'));
    expect(res.status).toBe(403);
  });

  it('requires rejectReason (400 if omitted)', async () => {
    h.setUser({ userId: 2, role: 'receptionist', name: 'Reception', username: 'receptionist', mustChangePassword: false });
    const res = await POST(makeRequest({ appointmentId: 1 }, 'tok'));
    expect(res.status).toBe(400);
  });

  it('allows receptionist to reject with saved rejectionReason', async () => {
    h.setUser({ userId: 2, role: 'receptionist', name: 'Reception', username: 'receptionist', mustChangePassword: false });
    const res = await POST(makeRequest({ appointmentId: 1, rejectReason: 'Unverified visit purpose' }, 'tok'));
    const data = (await res.json()) as { success: boolean };
    expect(res.status).toBe(200);
    expect(data.success).toBe(true);
    expect(h.updated[0].status).toBe('REJECTED');
    expect(h.updated[0].rejectionReason).toBe('Unverified visit purpose');
  });
});
