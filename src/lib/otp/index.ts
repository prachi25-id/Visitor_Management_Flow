import { TwilioVerifyProvider } from './twilio-provider';
import type { OtpProvider, OtpProviderName } from './types';

export * from './types';

class UnimplementedProvider implements OtpProvider {
  constructor(readonly name: OtpProviderName) {}

  isConfigured(): boolean {
    return false;
  }

  getStatus() {
    return {
      provider: this.name,
      configured: false,
      trialNotice: `Provider "${this.name}" adapter placeholder is registered; configure API credentials and adapter implementation to enable.`,
      supportedCountries: ['IN (+91)'],
    };
  }

  async sendOtp() {
    return {
      success: false,
      provider: this.name,
      errorCode: 'PROVIDER_NOT_CONFIGURED' as const,
      message: `OTP provider "${this.name}" is not yet enabled.`,
    };
  }

  async verifyOtp() {
    return {
      approved: false,
      provider: this.name,
      status: 'failed',
      errorCode: 'PROVIDER_NOT_CONFIGURED' as const,
      message: `OTP provider "${this.name}" is not yet enabled.`,
    };
  }
}

export function getOtpProvider(overrideName?: string): OtpProvider {
  const configured = (overrideName || process.env.OTP_PROVIDER || 'twilio').trim().toLowerCase();
  switch (configured) {
    case 'msg91':
      return new UnimplementedProvider('msg91');
    case 'fast2sms':
      return new UnimplementedProvider('fast2sms');
    case 'twilio':
    default:
      return new TwilioVerifyProvider();
  }
}
