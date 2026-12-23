import { describe, it, expect } from 'vitest';
import { normalizeIndianMobile, maskPhoneNumber } from '@/lib/phone';
import {
  generateQrToken,
  hashQrToken,
  decryptQrToken,
  encodeQrPayload,
  parseQrPayload,
  isPassExpired,
} from '@/lib/qr-pass';

describe('Indian Mobile Validation & E.164 Normalization', () => {
  it('normalizes 10-digit Indian mobile to +91XXXXXXXXXX', () => {
    const res = normalizeIndianMobile('9876543210');
    expect(res.valid).toBe(true);
    expect(res.e164).toBe('+919876543210');
  });

  it('normalizes +91 with spaces and hyphens', () => {
    const res = normalizeIndianMobile('+91 98765-43210');
    expect(res.valid).toBe(true);
    expect(res.e164).toBe('+919876543210');
  });

  it('normalizes leading 0 or 91 prefix', () => {
    expect(normalizeIndianMobile('09876543210').e164).toBe('+919876543210');
    expect(normalizeIndianMobile('919876543210').e164).toBe('+919876543210');
  });

  it('rejects invalid starting digits, short numbers, and non-Indian prefixes', () => {
    expect(normalizeIndianMobile('1234567890').valid).toBe(false);
    expect(normalizeIndianMobile('98765').valid).toBe(false);
    expect(normalizeIndianMobile('+14155552671').valid).toBe(false);
  });

  it('masks Indian phone numbers safely', () => {
    expect(maskPhoneNumber('+919876543210')).toBe('+91******3210');
  });
});

describe('QR Pass Cryptographic Token Helpers', () => {
  it('generates unique token, SHA-256 hash, and decryptable ciphertext without PII', () => {
    const { rawToken, tokenHash, encryptedToken } = generateQrToken();
    expect(rawToken.length).toBeGreaterThan(24);
    expect(hashQrToken(rawToken)).toBe(tokenHash);
    expect(decryptQrToken(encryptedToken)).toBe(rawToken);

    const payload = encodeQrPayload('IDQ-20261218-0001-ABCD', rawToken);
    expect(payload.startsWith('IDQPASS:IDQ-20261218-0001-ABCD:')).toBe(true);
    const parsed = parseQrPayload(payload);
    expect(parsed).toEqual({ passCode: 'IDQ-20261218-0001-ABCD', rawToken });

    const urlPayload = encodeQrPayload('IDQ-20261218-0001-ABCD', rawToken, 'http://localhost:4000');
    expect(urlPayload).toContain('/public/verify?code=IDQ-20261218-0001-ABCD&token=');
    expect(parseQrPayload(urlPayload)).toEqual({ passCode: 'IDQ-20261218-0001-ABCD', rawToken });

    const readablePayload = encodeQrPayload('IDQ-20261218-0001-ABCD', rawToken, {
      visitorName: 'Shivam',
      visitorCode: 'IDQ20261218002',
      company: 'Identiqa Technologies',
      personToMeet: 'Priya Nair',
      department: 'Human Resources',
      purposeOfVisit: 'Client meeting',
      visitDate: '2026-12-18T00:00:00.000Z',
      visitTime: '10:00',
      expiresAt: '2026-12-18T23:01:01.000Z',
      approvedBy: 'Front Desk Receptionist',
    });
    expect(readablePayload).toContain('Name: Shivam');
    expect(readablePayload).toContain('Company: Identiqa Technologies');
    expect(readablePayload).toContain('Host: Priya Nair');
    expect(readablePayload).toContain('Pass: IDQ-20261218-0001-ABCD');
    expect(parseQrPayload(readablePayload)).toEqual({ passCode: 'IDQ-20261218-0001-ABCD', rawToken });
    expect(parseQrPayload(readablePayload.replace(/\n/g, ' '))).toEqual({
      passCode: 'IDQ-20261218-0001-ABCD',
      rawToken,
    });
  });

  it('detects expired vs valid passes', () => {
    const past = new Date(Date.now() - 60_000);
    const future = new Date(Date.now() + 60_000);
    expect(isPassExpired(past)).toBe(true);
    expect(isPassExpired(future)).toBe(false);
  });
});
