import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { NextRequest } from 'next/server';

const h = vi.hoisted(() => {
  const inserted: Record<string, unknown>[] = [];
  let otpValid = true;

  const db = {
    insert: vi.fn(() => ({
      values: vi.fn((vals: Record<string, unknown>) => {
        inserted.push(vals);
        return { returning: vi.fn(() => Promise.resolve([{ id: 1, ...vals }])) };
      }),
    })),
    execute: vi.fn(() => Promise.resolve({ rows: [{ last_seq: 1 }] })),
  };

  const consumeApprovedOtpProof = vi.fn(async () =>
    otpValid ? { valid: true } : { valid: false, reason: 'OTP verification required.' }
  );

  return {
    inserted,
    db,
    consumeApprovedOtpProof,
    setOtpValid: (v: boolean) => {
      otpValid = v;
    },
  };
});

vi.mock('@/lib/db', () => ({ db: h.db }));
vi.mock('@/lib/otp/service', () => ({ consumeApprovedOtpProof: h.consumeApprovedOtpProof }));
vi.mock('@/lib/blacklist', () => ({ checkBlacklist: vi.fn(() => false) }));
vi.mock('next/server', () => ({
  NextResponse: class {
    status: number;
    body: unknown;
    constructor(body: unknown, init?: { status?: number }) {
      this.body = body;
      this.status = init?.status ?? 200;
    }
    static json(data: unknown, init?: { status?: number }) {
      return new this(data, init);
    }
    async json() {
      return this.body;
    }
  },
  NextRequest: class {},
}));

const { POST } = await import('@/app/api/scan-appointment/route');

function makeRequest(body: unknown, ip = '10.0.0.1') {
  return {
    json: async () => body,
    headers: {
      get: (k: string) => (k === 'x-forwarded-for' ? ip : null),
    },
    cookies: { get: () => undefined },
  } as unknown as NextRequest;
}

const baseBody = {
  visitorName: 'Ananya Deshmukh',
  visitorPhone: '+919876543210',
  visitorType: 'customer',
  visitObject: 'Aarav Sharma',
  visitPurpose: 'Project Review',
  appointmentDate: '2026-12-20',
  appointmentTime: '10:00',
  verificationToken: 'valid-server-otp-token',
};

describe('POST /api/scan-appointment — OTP Gated & Always PENDING_APPROVAL', () => {
  beforeEach(() => {
    h.inserted.length = 0;
    h.setOtpValid(true);
  });

  it('creates PENDING_APPROVAL appointment after valid OTP proof', async () => {
    const res = await POST(makeRequest(baseBody, '1.1.1.1'));
    const data = (await res.json()) as { success?: boolean; status?: string };

    expect(res.status).toBe(200);
    expect(data.success).toBe(true);
    expect(data.status).toBe('PENDING_APPROVAL');
    const appointment = h.inserted.find((v) => v.createdBy === 'visitor') as Record<string, unknown>;
    expect(appointment.status).toBe('PENDING_APPROVAL');
  });

  it('blocks submission without valid OTP verification token', async () => {
    h.setOtpValid(false);
    const res = await POST(makeRequest({ ...baseBody, verificationToken: '' }, '2.2.2.2'));
    expect(res.status).toBe(403);
    expect(h.inserted.length).toBe(0);
  });

  it('returns 400 when required fields are missing', async () => {
    const res = await POST(makeRequest({ ...baseBody, visitorPhone: '' }, '3.3.3.3'));
    expect(res.status).toBe(400);
  });
});
