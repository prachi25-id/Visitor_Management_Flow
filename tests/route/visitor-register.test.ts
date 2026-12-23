import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { NextRequest } from 'next/server';
import { resetRateLimitStore } from '@/lib/rate-limit';

const h = vi.hoisted(() => {
  let duplicateRows: any[] = [];
  let otpValid = true;
  const inserted: any[] = [];

  const db = {
    select: vi.fn(() => ({
      from: vi.fn(() => ({
        where: vi.fn(() => ({
          limit: vi.fn(() => Promise.resolve(duplicateRows)),
        })),
      })),
    })),
    insert: vi.fn(() => ({
      values: vi.fn((vals: any) => {
        inserted.push(vals);
        return {
          returning: vi.fn(() => Promise.resolve([{ id: 101, ...vals }])),
        };
      }),
    })),
    execute: vi.fn(() => Promise.resolve({ rows: [{ last_seq: 1 }] })),
  };

  const consumeApprovedOtpProof = vi.fn(async () =>
    otpValid
      ? { valid: true }
      : { valid: false, reason: 'OTP verification is invalid or already used.' }
  );

  return {
    db,
    inserted,
    consumeApprovedOtpProof,
    setDuplicateRows: (rows: any[]) => {
      duplicateRows = rows;
    },
    setOtpValid: (v: boolean) => {
      otpValid = v;
    },
  };
});

vi.mock('@/lib/db', () => ({ db: h.db }));
vi.mock('@/lib/otp/service', () => ({ consumeApprovedOtpProof: h.consumeApprovedOtpProof }));
vi.mock('@/lib/blacklist', () => ({ checkBlacklist: vi.fn(async () => null) }));
vi.mock('@/lib/audit', () => ({ recordAuditLog: vi.fn(async () => {}) }));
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

const { POST } = await import('@/app/api/visitors/register/route');

function makeReq(body: unknown, ip = '10.1.1.1') {
  return {
    json: async () => body,
    headers: { get: (k: string) => (k === 'x-forwarded-for' ? ip : null) },
  } as unknown as NextRequest;
}

const validPayload = {
  fullName: 'Ananya Deshmukh',
  mobileNumber: '+91 9876543210',
  email: 'ananya@acme.in',
  company: 'Acme India Pvt Ltd',
  personToMeet: 'Aarav Sharma',
  department: 'Engineering',
  purposeOfVisit: 'Architecture Review',
  expectedArrivalDate: '2026-12-20',
  expectedArrivalTime: '11:00',
  verificationToken: 'server-issued-proof-token',
};

describe('POST /api/visitors/register', () => {
  beforeEach(() => {
    resetRateLimitStore();
    h.setDuplicateRows([]);
    h.setOtpValid(true);
    h.inserted.length = 0;
  });

  it('creates PENDING_APPROVAL visitor registration after verified OTP', async () => {
    const res = await POST(makeReq(validPayload));
    const data = (await res.json()) as any;
    expect(res.status).toBe(201);
    expect(data.success).toBe(true);
    expect(data.status).toBe('PENDING_APPROVAL');
    expect(data.visitorCode).toMatch(/^IDQ\d{8}\d{3}$/);
    expect(data.qrPass).toBeUndefined();
    const aptInsert = h.inserted.find((r) => r.visitorCode);
    expect(aptInsert.status).toBe('PENDING_APPROVAL');
    expect(aptInsert.phoneVerified).toBe(true);
  });

  it('blocks registration when OTP is missing or unverified (ignores client verified=true)', async () => {
    h.setOtpValid(false);
    const res = await POST(
      makeReq({ ...validPayload, verificationToken: '', verified: true }, '10.1.1.2')
    );
    const data = (await res.json()) as any;
    expect(res.status).toBe(403);
    expect(data.otpRequired).toBe(true);
    expect(h.inserted.length).toBe(0);
  });

  it('prevents duplicate registration for same mobile on same date', async () => {
    h.setDuplicateRows([{ id: 1, visitorCode: 'IDQ20261220001', status: 'PENDING_APPROVAL' }]);
    const res = await POST(makeReq(validPayload, '10.1.1.3'));
    const data = (await res.json()) as any;
    expect(res.status).toBe(409);
    expect(data.duplicate).toBe(true);
  });
});
