import { NextRequest, NextResponse } from 'next/server';
import { handleSendOtp } from '@/lib/otp/service';
import { getClientIp } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body.phone !== 'string') {
      return NextResponse.json(
        {
          success: false,
          errorCode: 'INVALID_PHONE',
          message: 'Please provide a valid Indian mobile number.',
        },
        { status: 400 }
      );
    }

    const clientIp = getClientIp(request.headers);
    const userAgent = request.headers.get('user-agent');
    const result = await handleSendOtp(body.phone, clientIp, userAgent);

    return NextResponse.json(result.body, { status: result.httpStatus });
  } catch (error) {
    console.error('[API /api/otp/send] Unexpected error:', (error as Error).message);
    return NextResponse.json(
      {
        success: false,
        errorCode: 'PROVIDER_ERROR',
        message: 'Failed to process OTP request. Please try again.',
      },
      { status: 500 }
    );
  }
}
