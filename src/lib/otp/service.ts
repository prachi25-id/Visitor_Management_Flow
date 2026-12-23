import crypto from 'node:crypto';
import { db } from '@/lib/db';
import { otpVerifications } from '@/storage/database/shared/schema';
import { and, desc, eq, gt } from 'drizzle-orm';
import { normalizeIndianMobile, maskPhoneNumber } from '@/lib/phone';
import { checkRateLimit } from '@/lib/rate-limit';
import { recordAuditLog } from '@/lib/audit';
import { getOtpProvider, type OtpProvider } from './index';

export const OTP_RESEND_COOLDOWN_SECONDS = 60;
export const OTP_MAX_SEND_ATTEMPTS_PER_WINDOW = 5;
export const OTP_SEND_WINDOW_MS = 15 * 60 * 1000;
export const OTP_IP_MAX_SENDS_PER_HOUR = 20;
export const OTP_MAX_VERIFY_ATTEMPTS = 5;
export const OTP_VERIFY_TOKEN_TTL_MS = 30 * 60 * 1000;
export const OTP_CHALLENGE_TTL_MS = 10 * 60 * 1000;

export function hashVerificationToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export interface SendOtpServiceResponse {
  httpStatus: number;
  body: {
    success: boolean;
    phoneE164?: string;
    maskedPhone?: string;
    provider: string;
    cooldownSeconds?: number;
    errorCode?: string;
    message: string;
  };
}

export interface VerifyOtpServiceResponse {
  httpStatus: number;
  body: {
    success: boolean;
    verified: boolean;
    phoneE164?: string;
    verificationToken?: string;
    expiresAt?: string;
    errorCode?: string;
    message: string;
  };
}

export async function handleSendOtp(
  rawPhone: string,
  clientIp: string,
  userAgent: string | null,
  providerOverride?: OtpProvider
): Promise<SendOtpServiceResponse> {
  const provider = providerOverride ?? getOtpProvider();
  const normalized = normalizeIndianMobile(rawPhone);

  if (!normalized.valid || !normalized.e164) {
    return {
      httpStatus: 400,
      body: {
        success: false,
        provider: provider.name,
        errorCode: 'INVALID_PHONE',
        message: normalized.error || 'Invalid mobile number.',
      },
    };
  }

  const phoneE164 = normalized.e164;

  // IP-level rate limit
  const ipLimit = checkRateLimit('otp:send:ip', clientIp, OTP_IP_MAX_SENDS_PER_HOUR, 60 * 60 * 1000);
  if (!ipLimit.allowed) {
    return {
      httpStatus: 429,
      body: {
        success: false,
        provider: provider.name,
        errorCode: 'RATE_LIMITED',
        cooldownSeconds: ipLimit.retryAfterSeconds,
        message: `Too many OTP requests from this network. Try again in ${ipLimit.retryAfterSeconds}s.`,
      },
    };
  }

  // Phone-level cooldown check (in-memory + DB)
  const cooldownLimit = checkRateLimit(
    'otp:send:cooldown',
    phoneE164,
    1,
    OTP_RESEND_COOLDOWN_SECONDS * 1000
  );
  if (!cooldownLimit.allowed) {
    return {
      httpStatus: 429,
      body: {
        success: false,
        provider: provider.name,
        errorCode: 'COOLDOWN_ACTIVE',
        cooldownSeconds: cooldownLimit.retryAfterSeconds,
        message: `Please wait ${cooldownLimit.retryAfterSeconds} seconds before requesting another OTP.`,
      },
    };
  }

  // Phone-level max send attempts per window
  const phoneWindowLimit = checkRateLimit(
    'otp:send:window',
    phoneE164,
    OTP_MAX_SEND_ATTEMPTS_PER_WINDOW,
    OTP_SEND_WINDOW_MS
  );
  if (!phoneWindowLimit.allowed) {
    return {
      httpStatus: 429,
      body: {
        success: false,
        provider: provider.name,
        errorCode: 'MAX_SEND_ATTEMPTS',
        cooldownSeconds: phoneWindowLimit.retryAfterSeconds,
        message: 'Maximum OTP send attempts reached for this mobile number. Please try again later.',
      },
    };
  }

  // DB-backed cooldown check (survives serverless/restarts)
  const existingRows = await db
    .select()
    .from(otpVerifications)
    .where(and(eq(otpVerifications.phoneE164, phoneE164), eq(otpVerifications.status, 'pending')))
    .orderBy(desc(otpVerifications.lastSentAt))
    .limit(1);

  if (existingRows.length > 0) {
    const latest = existingRows[0];
    const elapsedSec = Math.floor((Date.now() - new Date(latest.lastSentAt).getTime()) / 1000);
    if (elapsedSec < OTP_RESEND_COOLDOWN_SECONDS) {
      const waitSec = OTP_RESEND_COOLDOWN_SECONDS - elapsedSec;
      return {
        httpStatus: 429,
        body: {
          success: false,
          provider: provider.name,
          errorCode: 'COOLDOWN_ACTIVE',
          cooldownSeconds: waitSec,
          message: `Please wait ${waitSec} seconds before resending OTP.`,
        },
      };
    }
    if (latest.sendAttempts >= OTP_MAX_SEND_ATTEMPTS_PER_WINDOW && new Date(latest.expiresAt) > new Date()) {
      return {
        httpStatus: 429,
        body: {
          success: false,
          provider: provider.name,
          errorCode: 'MAX_SEND_ATTEMPTS',
          message: 'Maximum OTP send attempts reached. Please wait until the current window expires.',
        },
      };
    }
  }

  const sendResult = await provider.sendOtp(phoneE164);

  if (!sendResult.success) {
    await recordAuditLog({
      action: 'OTP_SEND_FAILED',
      entityType: 'otp',
      entityId: maskPhoneNumber(phoneE164),
      details: {
        provider: provider.name,
        errorCode: sendResult.errorCode,
      },
      ipAddress: clientIp,
      userAgent,
    });

    const statusMap: Record<string, number> = {
      INVALID_PHONE: 400,
      UNVERIFIED_TRIAL_NUMBER: 403,
      COOLDOWN_ACTIVE: 429,
      MAX_SEND_ATTEMPTS: 429,
      RATE_LIMITED: 429,
      PROVIDER_NOT_CONFIGURED: 503,
      PROVIDER_ERROR: 502,
    };

    return {
      httpStatus: statusMap[sendResult.errorCode || 'PROVIDER_ERROR'] || 400,
      body: {
        success: false,
        provider: provider.name,
        errorCode: sendResult.errorCode,
        message: sendResult.message,
      },
    };
  }

  const expiresAt = new Date(Date.now() + OTP_CHALLENGE_TTL_MS);

  if (existingRows.length > 0 && new Date(existingRows[0].expiresAt) > new Date()) {
    await db
      .update(otpVerifications)
      .set({
        verificationSid: sendResult.verificationSid ?? existingRows[0].verificationSid,
        sendAttempts: existingRows[0].sendAttempts + 1,
        verifyAttempts: 0,
        lastSentAt: new Date(),
        expiresAt,
        ipAddress: clientIp,
        updatedAt: new Date(),
      })
      .where(eq(otpVerifications.id, existingRows[0].id));
  } else {
    await db.insert(otpVerifications).values({
      phoneE164,
      provider: provider.name,
      verificationSid: sendResult.verificationSid ?? null,
      status: 'pending',
      sendAttempts: 1,
      verifyAttempts: 0,
      lastSentAt: new Date(),
      expiresAt,
      ipAddress: clientIp,
    });
  }

  await recordAuditLog({
    action: 'OTP_SENT',
    entityType: 'otp',
    entityId: maskPhoneNumber(phoneE164),
    details: { provider: provider.name },
    ipAddress: clientIp,
    userAgent,
  });

  return {
    httpStatus: 200,
    body: {
      success: true,
      phoneE164,
      maskedPhone: maskPhoneNumber(phoneE164),
      provider: provider.name,
      cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      message: sendResult.message,
    },
  };
}

export async function handleVerifyOtp(
  rawPhone: string,
  rawCode: string,
  clientIp: string,
  userAgent: string | null,
  providerOverride?: OtpProvider
): Promise<VerifyOtpServiceResponse> {
  const provider = providerOverride ?? getOtpProvider();
  const normalized = normalizeIndianMobile(rawPhone);

  if (!normalized.valid || !normalized.e164) {
    return {
      httpStatus: 400,
      body: {
        success: false,
        verified: false,
        errorCode: 'INVALID_PHONE',
        message: normalized.error || 'Invalid mobile number.',
      },
    };
  }

  const phoneE164 = normalized.e164;
  const code = typeof rawCode === 'string' ? rawCode.trim() : '';

  if (!/^\d{4,8}$/.test(code)) {
    return {
      httpStatus: 400,
      body: {
        success: false,
        verified: false,
        errorCode: 'INVALID_OTP_FORMAT',
        message: 'Enter a valid numeric OTP code.',
      },
    };
  }

  // IP & phone rate limits for verification checks
  const ipVerifyLimit = checkRateLimit('otp:verify:ip', clientIp, 30, 15 * 60 * 1000);
  if (!ipVerifyLimit.allowed) {
    return {
      httpStatus: 429,
      body: {
        success: false,
        verified: false,
        errorCode: 'RATE_LIMITED',
        message: 'Too many OTP verification attempts from this IP. Please wait.',
      },
    };
  }

  const phoneVerifyLimit = checkRateLimit(
    'otp:verify:phone',
    phoneE164,
    OTP_MAX_VERIFY_ATTEMPTS * 2,
    15 * 60 * 1000
  );
  if (!phoneVerifyLimit.allowed) {
    return {
      httpStatus: 429,
      body: {
        success: false,
        verified: false,
        errorCode: 'RATE_LIMITED',
        message: 'Too many verification attempts for this mobile number. Please wait.',
      },
    };
  }

  // Check active pending verification challenge in DB
  const pendingRows = await db
    .select()
    .from(otpVerifications)
    .where(and(eq(otpVerifications.phoneE164, phoneE164), eq(otpVerifications.status, 'pending')))
    .orderBy(desc(otpVerifications.lastSentAt))
    .limit(1);

  if (pendingRows.length === 0) {
    return {
      httpStatus: 400,
      body: {
        success: false,
        verified: false,
        errorCode: 'EXPIRED_OR_NOT_FOUND',
        message: 'No active OTP challenge found. Please request a new OTP.',
      },
    };
  }

  const challenge = pendingRows[0];
  if (new Date(challenge.expiresAt) <= new Date()) {
    await db
      .update(otpVerifications)
      .set({ status: 'expired', updatedAt: new Date() })
      .where(eq(otpVerifications.id, challenge.id));
    return {
      httpStatus: 400,
      body: {
        success: false,
        verified: false,
        errorCode: 'EXPIRED_OR_NOT_FOUND',
        message: 'OTP has expired. Please request a new one.',
      },
    };
  }

  if (challenge.verifyAttempts >= OTP_MAX_VERIFY_ATTEMPTS) {
    await db
      .update(otpVerifications)
      .set({ status: 'failed', updatedAt: new Date() })
      .where(eq(otpVerifications.id, challenge.id));
    return {
      httpStatus: 429,
      body: {
        success: false,
        verified: false,
        errorCode: 'MAX_VERIFY_ATTEMPTS',
        message: 'Maximum OTP verification attempts reached. Please request a new OTP.',
      },
    };
  }

  // Verify against Twilio Verify API
  const verifyResult = await provider.verifyOtp(phoneE164, code);

  if (!verifyResult.approved) {
    const nextAttempts = challenge.verifyAttempts + 1;
    const nextStatus =
      verifyResult.errorCode === 'EXPIRED_OR_NOT_FOUND'
        ? 'expired'
        : nextAttempts >= OTP_MAX_VERIFY_ATTEMPTS || verifyResult.errorCode === 'MAX_VERIFY_ATTEMPTS'
          ? 'failed'
          : 'pending';

    await db
      .update(otpVerifications)
      .set({
        verifyAttempts: nextAttempts,
        status: nextStatus,
        updatedAt: new Date(),
      })
      .where(eq(otpVerifications.id, challenge.id));

    await recordAuditLog({
      action: 'OTP_VERIFY_FAILED',
      entityType: 'otp',
      entityId: maskPhoneNumber(phoneE164),
      details: {
        provider: provider.name,
        errorCode: verifyResult.errorCode,
        attempt: nextAttempts,
      },
      ipAddress: clientIp,
      userAgent,
    });

    const httpStatus =
      verifyResult.errorCode === 'MAX_VERIFY_ATTEMPTS' || verifyResult.errorCode === 'RATE_LIMITED'
        ? 429
        : verifyResult.errorCode === 'PROVIDER_NOT_CONFIGURED'
          ? 503
          : verifyResult.errorCode === 'PROVIDER_ERROR'
            ? 502
            : 400;

    return {
      httpStatus,
      body: {
        success: false,
        verified: false,
        errorCode: verifyResult.errorCode || 'INVALID_CODE',
        message: verifyResult.message,
      },
    };
  }

  // Approved by Twilio! Issue single-use server verification proof token (never store raw token)
  const verificationToken = crypto.randomBytes(32).toString('base64url');
  const verificationTokenHash = hashVerificationToken(verificationToken);
  const tokenExpiresAt = new Date(Date.now() + OTP_VERIFY_TOKEN_TTL_MS);

  await db
    .update(otpVerifications)
    .set({
      status: 'approved',
      verifyAttempts: challenge.verifyAttempts + 1,
      verifiedAt: new Date(),
      verificationTokenHash,
      expiresAt: tokenExpiresAt,
      updatedAt: new Date(),
    })
    .where(eq(otpVerifications.id, challenge.id));

  await recordAuditLog({
    action: 'OTP_VERIFIED',
    entityType: 'otp',
    entityId: maskPhoneNumber(phoneE164),
    details: { provider: provider.name },
    ipAddress: clientIp,
    userAgent,
  });

  return {
    httpStatus: 200,
    body: {
      success: true,
      verified: true,
      phoneE164,
      verificationToken,
      expiresAt: tokenExpiresAt.toISOString(),
      message: 'Mobile number verified successfully.',
    },
  };
}

/**
 * Verifies and atomically consumes an approved OTP verification token during visitor registration.
 * Prevents OTP replay and rejects any client-supplied verified=true without valid proof.
 */
export async function consumeApprovedOtpProof(
  phoneE164: string,
  verificationToken: string
): Promise<{ valid: boolean; reason?: string }> {
  if (!verificationToken || typeof verificationToken !== 'string') {
    return { valid: false, reason: 'Phone verification token is required.' };
  }

  const tokenHash = hashVerificationToken(verificationToken.trim());
  const now = new Date();

  const updated = await db
    .update(otpVerifications)
    .set({
      status: 'consumed',
      consumedAt: now,
      updatedAt: now,
    })
    .where(
      and(
        eq(otpVerifications.phoneE164, phoneE164),
        eq(otpVerifications.status, 'approved'),
        eq(otpVerifications.verificationTokenHash, tokenHash),
        gt(otpVerifications.expiresAt, now)
      )
    )
    .returning({ id: otpVerifications.id });

  if (updated.length === 0) {
    return {
      valid: false,
      reason: 'OTP verification is invalid, expired, or has already been used. Please verify your mobile number again.',
    };
  }

  return { valid: true };
}
