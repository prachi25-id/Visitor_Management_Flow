import twilio from 'twilio';
import type { OtpProvider, OtpProviderStatus, OtpSendResult, OtpVerifyResult } from './types';

interface TwilioErrorShape {
  code?: number | string;
  status?: number;
  message?: string;
}

function getTwilioConfig(): {
  accountSid: string;
  authToken: string;
  verifyServiceSid: string;
} | null {
  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const verifyServiceSid = process.env.TWILIO_VERIFY_SERVICE_SID?.trim();

  if (!accountSid || !authToken || !verifyServiceSid) {
    return null;
  }
  return { accountSid, authToken, verifyServiceSid };
}

function classifyTwilioSendError(err: unknown): {
  errorCode: OtpSendResult['errorCode'];
  message: string;
} {
  const e = (err || {}) as TwilioErrorShape;
  const code = Number(e.code);
  const rawMsg = String(e.message || '').toLowerCase();

  // Trial restriction: unverified recipient number
  if (
    code === 21608 ||
    code === 21219 ||
    rawMsg.includes('unverified') ||
    (rawMsg.includes('trial') && rawMsg.includes('verified'))
  ) {
    return {
      errorCode: 'UNVERIFIED_TRIAL_NUMBER',
      message:
        'This mobile number is not verified on the current Twilio trial account. Trial accounts can only send OTP SMS to pre-verified recipient numbers.',
    };
  }

  // Invalid phone number
  if (code === 21211 || code === 60200) {
    return {
      errorCode: 'INVALID_PHONE',
      message: 'The phone number format was rejected by the SMS verification provider.',
    };
  }

  // Max send attempts or rate limit from Twilio
  if (code === 60203) {
    return {
      errorCode: 'MAX_SEND_ATTEMPTS',
      message: 'Maximum OTP send attempts reached for this number. Please wait before trying again.',
    };
  }

  if (code === 20429 || e.status === 429) {
    return {
      errorCode: 'RATE_LIMITED',
      message: 'SMS verification rate limit reached. Please wait a moment and retry.',
    };
  }

  // Auth / config errors (do not leak credentials!)
  if (code === 20003 || e.status === 401 || e.status === 403) {
    return {
      errorCode: 'PROVIDER_ERROR',
      message: 'OTP service authentication failed. Please contact the system administrator.',
    };
  }

  return {
    errorCode: 'PROVIDER_ERROR',
    message: 'Unable to send verification SMS right now. Please try again shortly.',
  };
}

function classifyTwilioVerifyError(err: unknown): {
  errorCode: OtpVerifyResult['errorCode'];
  message: string;
} {
  const e = (err || {}) as TwilioErrorShape;
  const code = Number(e.code);

  // 20404: VerificationCheck resource not found (expired, already used, or never sent)
  if (code === 20404 || e.status === 404) {
    return {
      errorCode: 'EXPIRED_OR_NOT_FOUND',
      message: 'Verification code has expired or is invalid. Please request a new OTP.',
    };
  }

  // 60202: Max check attempts reached
  if (code === 60202) {
    return {
      errorCode: 'MAX_VERIFY_ATTEMPTS',
      message: 'Maximum verification attempts exceeded. Please request a new OTP.',
    };
  }

  if (code === 60200) {
    return {
      errorCode: 'INVALID_OTP_FORMAT',
      message: 'Invalid OTP format or parameters.',
    };
  }

  if (code === 20429 || e.status === 429) {
    return {
      errorCode: 'RATE_LIMITED',
      message: 'Too many verification requests. Please wait before retrying.',
    };
  }

  return {
    errorCode: 'PROVIDER_ERROR',
    message: 'OTP verification failed due to a provider error. Please try again.',
  };
}

export class TwilioVerifyProvider implements OtpProvider {
  readonly name = 'twilio' as const;

  isConfigured(): boolean {
    return getTwilioConfig() !== null;
  }

  getStatus(): OtpProviderStatus {
    return {
      provider: this.name,
      configured: this.isConfigured(),
      trialNotice:
        'Twilio Free Trial accounts only deliver OTP SMS to verified recipient numbers (up to 5). Unverified numbers are rejected by Twilio.',
      supportedCountries: ['IN (+91)'],
    };
  }

  async sendOtp(phoneE164: string): Promise<OtpSendResult> {
    const config = getTwilioConfig();
    if (!config) {
      return {
        success: false,
        provider: this.name,
        errorCode: 'PROVIDER_NOT_CONFIGURED',
        message: 'OTP verification service is not configured on the server.',
      };
    }

    try {
      const client = twilio(config.accountSid, config.authToken);
      const verification = await client.verify.v2
        .services(config.verifyServiceSid)
        .verifications.create({
          to: phoneE164,
          channel: 'sms',
        });

      return {
        success: true,
        provider: this.name,
        status: verification.status,
        verificationSid: verification.sid,
        message: 'OTP sent via SMS. Please check your phone.',
      };
    } catch (err) {
      const classified = classifyTwilioSendError(err);
      // Log safe error classification without phone/OTP/credentials
      console.warn('[OTP][Twilio] sendOtp failed:', classified.errorCode);
      return {
        success: false,
        provider: this.name,
        errorCode: classified.errorCode,
        message: classified.message,
      };
    }
  }

  async verifyOtp(phoneE164: string, code: string): Promise<OtpVerifyResult> {
    const config = getTwilioConfig();
    if (!config) {
      return {
        approved: false,
        provider: this.name,
        status: 'failed',
        errorCode: 'PROVIDER_NOT_CONFIGURED',
        message: 'OTP verification service is not configured on the server.',
      };
    }

    try {
      const client = twilio(config.accountSid, config.authToken);
      const check = await client.verify.v2
        .services(config.verifyServiceSid)
        .verificationChecks.create({
          to: phoneE164,
          code,
        });

      // Strictly accept ONLY status === 'approved'
      if (check.status === 'approved') {
        return {
          approved: true,
          provider: this.name,
          status: check.status,
          verificationSid: check.sid,
          message: 'Mobile number verified successfully.',
        };
      }

      return {
        approved: false,
        provider: this.name,
        status: check.status || 'rejected',
        errorCode: 'INVALID_CODE',
        message: 'Invalid or incorrect verification code. Please check and try again.',
      };
    } catch (err) {
      const classified = classifyTwilioVerifyError(err);
      console.warn('[OTP][Twilio] verifyOtp failed:', classified.errorCode);
      return {
        approved: false,
        provider: this.name,
        status: 'failed',
        errorCode: classified.errorCode,
        message: classified.message,
      };
    }
  }
}
