import { describe, it, expect, vi, beforeEach } from 'vitest';
import { resetRateLimitStore } from '@/lib/rate-limit';
import type { OtpProvider } from '@/lib/otp/types';

const h = vi.hoisted(() => {
  let rows: any[] = [];
  const inserted: any[] = [];
  const updated: any[] = [];

  const db = {
    select: vi.fn(() => ({
      from: vi.fn(() => ({
        where: vi.fn(() => ({
          orderBy: vi.fn(() => ({
            limit: vi.fn(() => Promise.resolve(rows)),
          })),
        })),
      })),
    })),
    insert: vi.fn(() => ({
      values: vi.fn((vals: any) => {
        inserted.push(vals);
        return { returning: vi.fn(() => Promise.resolve([{ id: 1, ...vals }])) };
      }),
    })),
    update: vi.fn(() => ({
      set: vi.fn((vals: any) => {
        updated.push(vals);
        return {
          where: vi.fn(() => ({
            returning: vi.fn(() => Promise.resolve([{ id: 1, ...vals }])),
          })),
        };
      }),
    })),
  };

  return {
    db,
    inserted,
    updated,
    setRows: (r: any[]) => {
      rows = r;
    },
  };
});

vi.mock('@/lib/db', () => ({ db: h.db }));
vi.mock('@/lib/audit', () => ({ recordAuditLog: vi.fn(() => Promise.resolve()) }));

const { handleSendOtp, handleVerifyOtp } = await import('@/lib/otp/service');

function mockProvider(overrides: Partial<OtpProvider> = {}): OtpProvider {
  return {
    name: 'twilio',
    isConfigured: () => true,
    getStatus: () => ({
      provider: 'twilio',
      configured: true,
      trialNotice: 'Trial',
      supportedCountries: ['IN (+91)'],
    }),
    sendOtp: vi.fn(async () => ({
      success: true,
      provider: 'twilio' as const,
      status: 'pending',
      verificationSid: 'VE123',
      message: 'OTP sent via SMS.',
    })),
    verifyOtp: vi.fn(async () => ({
      approved: true,
      provider: 'twilio' as const,
      status: 'approved',
      verificationSid: 'VE123',
      message: 'Approved',
    })),
    ...overrides,
  };
}

describe('OTP Service Security & Twilio Trial Handling', () => {
  beforeEach(() => {
    resetRateLimitStore();
    h.setRows([]);
    h.inserted.length = 0;
    h.updated.length = 0;
  });

  it('sends OTP to valid verified Indian mobile and never stores raw OTP', async () => {
    const provider = mockProvider();
    const res = await handleSendOtp('9876543210', '10.0.0.1', 'vitest', provider);
    expect(res.httpStatus).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.phoneE164).toBe('+919876543210');
    expect(h.inserted[0].phoneE164).toBe('+919876543210');
    expect((h.inserted[0] as any).otp).toBeUndefined();
  });

  it('handles unverified trial recipient gracefully without faking delivery', async () => {
    const provider = mockProvider({
      sendOtp: vi.fn(async () => ({
        success: false,
        provider: 'twilio' as const,
        errorCode: 'UNVERIFIED_TRIAL_NUMBER' as const,
        message: 'Unverified trial number',
      })),
    });
    const res = await handleSendOtp('9876543211', '10.0.0.2', 'vitest', provider);
    expect(res.httpStatus).toBe(403);
    expect(res.body.success).toBe(false);
    expect(res.body.errorCode).toBe('UNVERIFIED_TRIAL_NUMBER');
    expect(h.inserted.length).toBe(0);
  });

  it('enforces resend cooldown on rapid repeat requests', async () => {
    const provider = mockProvider();
    const first = await handleSendOtp('9876543212', '10.0.0.3', 'vitest', provider);
    expect(first.httpStatus).toBe(200);

    const second = await handleSendOtp('9876543212', '10.0.0.3', 'vitest', provider);
    expect(second.httpStatus).toBe(429);
    expect(second.body.errorCode).toBe('COOLDOWN_ACTIVE');
  });

  it('verifies correct OTP and issues single-use verificationToken', async () => {
    h.setRows([
      {
        id: 1,
        phoneE164: '+919876543210',
        status: 'pending',
        verifyAttempts: 0,
        expiresAt: new Date(Date.now() + 300_000),
      },
    ]);
    const provider = mockProvider();
    const res = await handleVerifyOtp('+919876543210', '123456', '10.0.0.4', 'vitest', provider);
    expect(res.httpStatus).toBe(200);
    expect(res.body.verified).toBe(true);
    expect(typeof res.body.verificationToken).toBe('string');
    expect(h.updated[0].status).toBe('approved');
  });

  it('rejects incorrect OTP and increments attempt counter', async () => {
    h.setRows([
      {
        id: 1,
        phoneE164: '+919876543210',
        status: 'pending',
        verifyAttempts: 0,
        expiresAt: new Date(Date.now() + 300_000),
      },
    ]);
    const provider = mockProvider({
      verifyOtp: vi.fn(async () => ({
        approved: false,
        provider: 'twilio' as const,
        status: 'pending',
        errorCode: 'INVALID_CODE' as const,
        message: 'Invalid code',
      })),
    });
    const res = await handleVerifyOtp('+919876543210', '000000', '10.0.0.5', 'vitest', provider);
    expect(res.httpStatus).toBe(400);
    expect(res.body.verified).toBe(false);
    expect(h.updated[0].verifyAttempts).toBe(1);
  });

  it('rejects expired OTP challenge', async () => {
    h.setRows([
      {
        id: 1,
        phoneE164: '+919876543210',
        status: 'pending',
        verifyAttempts: 0,
        expiresAt: new Date(Date.now() - 10_000),
      },
    ]);
    const provider = mockProvider();
    const res = await handleVerifyOtp('+919876543210', '123456', '10.0.0.6', 'vitest', provider);
    expect(res.httpStatus).toBe(400);
    expect(res.body.errorCode).toBe('EXPIRED_OR_NOT_FOUND');
    expect(h.updated[0].status).toBe('expired');
  });

  it('handles Twilio API failure safely without leaking secrets', async () => {
    const provider = mockProvider({
      sendOtp: vi.fn(async () => ({
        success: false,
        provider: 'twilio' as const,
        errorCode: 'PROVIDER_ERROR' as const,
        message: 'Unable to send verification SMS right now.',
      })),
    });
    const res = await handleSendOtp('9876543219', '10.0.0.7', 'vitest', provider);
    expect(res.httpStatus).toBe(502);
    expect(res.body.message).not.toContain('77a6');
    expect(res.body.message).not.toContain('AC023');
  });
});
