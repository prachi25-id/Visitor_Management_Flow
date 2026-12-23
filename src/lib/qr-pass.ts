import crypto from 'node:crypto';

const QR_PAYLOAD_PREFIX = 'IDQPASS';

function getEncryptionKey(): Buffer {
  const secret = process.env.TOKEN_SECRET || '__DEV_FALLBACK_KEY_CHANGE_IN_PROD__';
  return crypto.createHash('sha256').update(`qr-pass-key:${secret}`).digest();
}

/**
 * Generates a cryptographically secure random QR token and its SHA-256 hash.
 * Raw token is never stored in plaintext in the database.
 */
export function generateQrToken(): {
  rawToken: string;
  tokenHash: string;
  encryptedToken: string;
} {
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashQrToken(rawToken);
  const encryptedToken = encryptQrToken(rawToken);
  return { rawToken, tokenHash, encryptedToken };
}

export function hashQrToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function encryptQrToken(rawToken: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(rawToken, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function decryptQrToken(payload: string): string | null {
  try {
    const parts = payload.split('.');
    if (parts.length !== 3) return null;
    const [ivB64, tagB64, dataB64] = parts;
    const key = getEncryptionKey();
    const iv = Buffer.from(ivB64, 'base64url');
    const tag = Buffer.from(tagB64, 'base64url');
    const data = Buffer.from(dataB64, 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

export interface QrPassReadableDetails {
  visitorName?: string | null;
  visitorCode?: string | null;
  company?: string | null;
  personToMeet?: string | null;
  department?: string | null;
  purposeOfVisit?: string | null;
  visitDate?: Date | string | null;
  visitTime?: string | null;
  expiresAt?: Date | string | null;
  approvedBy?: string | null;
}

function sanitizeLineValue(value?: string | null): string {
  if (!value) return '';
  return String(value).replace(/[\r\n]+/g, ' ').trim();
}

function formatPassVisitDate(dateVal?: Date | string | null, timeVal?: string | null): string {
  const cleanTime = sanitizeLineValue(timeVal);
  if (!dateVal) return cleanTime;
  const d = dateVal instanceof Date ? dateVal : new Date(dateVal);
  if (Number.isNaN(d.getTime())) return cleanTime;
  const datePart = d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return cleanTime ? `${datePart}, ${cleanTime}` : datePart;
}

function formatPassExpiry(dateVal?: Date | string | null): string {
  if (!dateVal) return '';
  const d = dateVal instanceof Date ? dateVal : new Date(dateVal);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
}

/**
 * Encodes a QR pass string.
 * When visitor pass details are provided, encodes a clean human-readable visitor pass
 * so standard QR scanners / Google Lens immediately show visitor details along with
 * Pass Code and cryptographic Token for Guard Scanner verification.
 */
export function encodeQrPayload(
  passCode: string,
  rawToken: string,
  detailsOrBaseUrl?: QrPassReadableDetails | string
): string {
  if (typeof detailsOrBaseUrl === 'string' && detailsOrBaseUrl.trim()) {
    const cleanBase = detailsOrBaseUrl.replace(/\/+$/, '');
    return `${cleanBase}/public/verify?code=${encodeURIComponent(passCode)}&token=${encodeURIComponent(rawToken)}`;
  }

  if (detailsOrBaseUrl && typeof detailsOrBaseUrl === 'object') {
    const lines = ['Identiqa Technologies - Visitor Pass'];
    const add = (label: string, val?: string | null) => {
      const clean = sanitizeLineValue(val);
      if (clean) lines.push(`${label}: ${clean}`);
    };

    add('Name', detailsOrBaseUrl.visitorName);
    add('Company', detailsOrBaseUrl.company);
    add('Host', detailsOrBaseUrl.personToMeet);
    add('Department', detailsOrBaseUrl.department);
    add('Purpose', detailsOrBaseUrl.purposeOfVisit);
    add('Visit', formatPassVisitDate(detailsOrBaseUrl.visitDate, detailsOrBaseUrl.visitTime));
    add('Ref', detailsOrBaseUrl.visitorCode);
    add('Pass', passCode);
    add('Valid Until', formatPassExpiry(detailsOrBaseUrl.expiresAt));
    add('Approved By', detailsOrBaseUrl.approvedBy);
    add('Token', rawToken);

    return lines.join('\n');
  }

  return `${QR_PAYLOAD_PREFIX}:${passCode}:${rawToken}`;
}

export function getPublicOriginFromHeaders(headers: Headers): string | undefined {
  const configured = process.env.APP_BASE_URL?.trim();
  const host = headers.get('x-forwarded-host') || headers.get('host');
  if (host) {
    const proto = headers.get('x-forwarded-proto') || (host.startsWith('localhost') || host.startsWith('127.') ? 'http' : 'https');
    return `${proto}://${host}`;
  }
  return configured || undefined;
}

/**
 * Parses a scanned QR string or token input into { passCode, rawToken }.
 * Accepts:
 *   - "IDQPASS:<passCode>:<rawToken>"
 *   - JSON string with { p, t } or { passCode, token }
 *   - URL containing ?code=...&token=... or ?token=...
 *   - Bare rawToken
 */
export function parseQrPayload(input: string): { passCode: string | null; rawToken: string } | null {
  const trimmed = input?.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith(`${QR_PAYLOAD_PREFIX}:`)) {
    const parts = trimmed.split(':');
    if (parts.length >= 3 && parts[2]) {
      return { passCode: parts[1] || null, rawToken: parts.slice(2).join(':') };
    }
    return null;
  }

  if (trimmed.startsWith('{')) {
    try {
      const obj = JSON.parse(trimmed) as Record<string, unknown>;
      const rawToken = typeof obj.t === 'string' ? obj.t : typeof obj.token === 'string' ? obj.token : '';
      const passCode = typeof obj.p === 'string' ? obj.p : typeof obj.passCode === 'string' ? obj.passCode : null;
      if (rawToken) return { passCode, rawToken };
    } catch {
      return null;
    }
  }

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    try {
      const url = new URL(trimmed);
      const rawToken = url.searchParams.get('token') || url.searchParams.get('t') || '';
      const passCode = url.searchParams.get('code') || url.searchParams.get('p');
      if (rawToken) return { passCode, rawToken };
    } catch {
      return null;
    }
  }

  // Human-readable Identiqa Visitor Pass text format (supports multiline or whitespace-collapsed scanners)
  const tokenMatch = trimmed.match(/(?:^|\s)Token:\s*([A-Za-z0-9_-]{16,128})(?:\s|$)/i);
  if (tokenMatch?.[1]) {
    const passMatch = trimmed.match(/(?:^|\s)Pass:\s*(IDQ-[A-Z0-9-]+)/i);
    return {
      passCode: passMatch?.[1]?.trim() || null,
      rawToken: tokenMatch[1].trim(),
    };
  }

  // Bare token (must look like base64url token >= 16 chars)
  if (/^[A-Za-z0-9_-]{16,128}$/.test(trimmed)) {
    return { passCode: null, rawToken: trimmed };
  }

  return null;
}

export function generatePassCode(appointmentId: number): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `IDQ-${y}${m}${d}-${String(appointmentId).padStart(4, '0')}-${suffix}`;
}

export function constantTimeHexEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

export function isPassExpired(expiresAt: Date, now: Date = new Date()): boolean {
  return now.getTime() > expiresAt.getTime();
}
