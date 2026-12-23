export type OtpProviderName = 'twilio' | 'msg91' | 'fast2sms';

export type OtpSendErrorCode =
  | 'INVALID_PHONE'
  | 'PROVIDER_NOT_CONFIGURED'
  | 'UNVERIFIED_TRIAL_NUMBER'
  | 'COOLDOWN_ACTIVE'
  | 'MAX_SEND_ATTEMPTS'
  | 'RATE_LIMITED'
  | 'PROVIDER_ERROR';

export type OtpVerifyErrorCode =
  | 'INVALID_PHONE'
  | 'INVALID_OTP_FORMAT'
  | 'PROVIDER_NOT_CONFIGURED'
  | 'INVALID_CODE'
  | 'EXPIRED_OR_NOT_FOUND'
  | 'MAX_VERIFY_ATTEMPTS'
  | 'RATE_LIMITED'
  | 'PROVIDER_ERROR';

export interface OtpSendResult {
  success: boolean;
  provider: OtpProviderName;
  status?: string;
  verificationSid?: string;
  errorCode?: OtpSendErrorCode;
  message: string;
  retryAfterSeconds?: number;
}

export interface OtpVerifyResult {
  approved: boolean;
  provider: OtpProviderName;
  status: string;
  verificationSid?: string;
  errorCode?: OtpVerifyErrorCode;
  message: string;
}

export interface OtpProviderStatus {
  provider: OtpProviderName;
  configured: boolean;
  trialNotice: string;
  supportedCountries: string[];
}

export interface OtpProvider {
  readonly name: OtpProviderName;
  isConfigured(): boolean;
  getStatus(): OtpProviderStatus;
  sendOtp(phoneE164: string): Promise<OtpSendResult>;
  verifyOtp(phoneE164: string, code: string): Promise<OtpVerifyResult>;
}
