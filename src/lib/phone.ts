/**
 * Phone number validation, E.164 normalization (focused on India +91), and masking utilities.
 */

export interface PhoneValidationResult {
  valid: boolean;
  e164: string | null;
  nationalNumber: string | null;
  error?: string;
}

/**
 * Normalizes and validates an Indian mobile number to E.164 format (+91XXXXXXXXXX).
 * Accepts:
 *  - 10-digit Indian mobile starting with 6, 7, 8, or 9 (e.g. 9876543210)
 *  - Leading 0 + 10 digits (e.g. 09876543210)
 *  - 91 + 10 digits (e.g. 919876543210)
 *  - +91 + 10 digits (with optional spaces, hyphens, or parentheses)
 */
export function normalizeIndianMobile(input: string): PhoneValidationResult {
  if (!input || typeof input !== 'string') {
    return { valid: false, e164: null, nationalNumber: null, error: 'Mobile number is required.' };
  }

  // Strip whitespace, dashes, dots, and parentheses
  const cleaned = input.trim().replace(/[\s\-().]/g, '');

  if (!cleaned) {
    return { valid: false, e164: null, nationalNumber: null, error: 'Mobile number is required.' };
  }

  // Check if user supplied another country code explicitly (starts with + not followed by 91)
  if (cleaned.startsWith('+') && !cleaned.startsWith('+91')) {
    return {
      valid: false,
      e164: null,
      nationalNumber: null,
      error: 'Only Indian mobile numbers (+91XXXXXXXXXX) are supported at this time.',
    };
  }

  let digits = cleaned.startsWith('+') ? cleaned.slice(1) : cleaned;

  // Reject non-digits
  if (!/^\d+$/.test(digits)) {
    return {
      valid: false,
      e164: null,
      nationalNumber: null,
      error: 'Mobile number must contain only digits.',
    };
  }

  if (digits.startsWith('91') && digits.length === 12) {
    digits = digits.slice(2);
  } else if (digits.startsWith('0') && digits.length === 11) {
    digits = digits.slice(1);
  }

  if (!/^[6-9]\d{9}$/.test(digits)) {
    return {
      valid: false,
      e164: null,
      nationalNumber: null,
      error: 'Enter a valid 10-digit Indian mobile number (e.g. +91 9876543210).',
    };
  }

  return {
    valid: true,
    e164: `+91${digits}`,
    nationalNumber: digits,
  };
}

/**
 * Masks a phone number for display/logging (e.g., +919876543210 -> +91******3210).
 */
export function maskPhoneNumber(phone: string | null | undefined): string {
  if (!phone) return '';
  const trimmed = phone.trim();
  if (trimmed.length <= 4) return '****';
  if (trimmed.startsWith('+91') && trimmed.length === 13) {
    return `+91******${trimmed.slice(-4)}`;
  }
  return `${trimmed.slice(0, 3)}****${trimmed.slice(-4)}`;
}
