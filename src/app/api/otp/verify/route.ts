import { NextRequest, NextResponse } from 'next/server';
import { handleVerifyOtp } from '@/lib/otp/service';
import { getClientIp } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body.phone !== 'string' || typeof body.code !== 'string') {
      return NextResponse.json(
        {
          success: false,
          verified: false,
          errorCode: 'INVALID_OTP_FORMAT',
          message: 'Mobile number and OTP code are required.',
        },
        { status: 400 }
      );
    }

    const clientIp = getClientIp(request.headers);
    const userAgent = request.headers.get('user-agent');
    const result = await handleVerifyOtp(body.phone, body.code, clientIp, userAgent);

    return NextResponse.json(result.body, { status: result.httpStatus });
  } catch (error) {
    console.error('[API /api/otp/verify] Unexpected error:', (error as Error).message);
    return NextResponse.json(
      {
        success: false,
        verified: false,
        errorCode: 'PROVIDER_ERROR',
        message: 'Failed to verify OTP. Please try again.',
      },
      { status: 500 }
    );
  }
}
