import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { systemSettings, SYSTEM_SETTING_KEYS } from '@/storage/database/shared/schema';
import { eq } from 'drizzle-orm';
import { requireAuth } from '@/lib/auth';
import { getOtpProvider } from '@/lib/otp';
import { recordAuditLog } from '@/lib/audit';
import { getClientIp } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const authResult = requireAuth(request, ['admin']);
    if (authResult instanceof NextResponse) return authResult;

    const settings = await db.select().from(systemSettings);
    const settingsMap: Record<string, string> = {};
    settings.forEach((s) => {
      settingsMap[s.key] = s.value;
    });

    const otpProviderName = settingsMap[SYSTEM_SETTING_KEYS.OTP_PROVIDER] || process.env.OTP_PROVIDER || 'twilio';

    return NextResponse.json({
      autoApprove: settingsMap[SYSTEM_SETTING_KEYS.AUTO_APPROVE] === 'true',
      reviewEnabled: settingsMap[SYSTEM_SETTING_KEYS.REVIEW_ENABLED] !== 'false',
      qrPassExpiryHours: Number(settingsMap[SYSTEM_SETTING_KEYS.QR_PASS_EXPIRY_HOURS] || process.env.QR_PASS_EXPIRY_HOURS || 12),
      dataRetentionDays: Number(settingsMap[SYSTEM_SETTING_KEYS.DATA_RETENTION_DAYS] || 90),
      otpProvider: otpProviderName,
      otpProviderStatus: getOtpProvider(otpProviderName).getStatus(),
    });
  } catch (error) {
    console.error('[API /api/admin/settings] GET Error:', (error as Error).message);
    return NextResponse.json({ error: 'Failed to load settings.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const authResult = requireAuth(request, ['admin']);
    if (authResult instanceof NextResponse) return authResult;

    const body = await request.json().catch(() => null);
    if (!body) {
      return NextResponse.json({ error: 'Invalid settings payload.' }, { status: 400 });
    }

    const { autoApprove, reviewEnabled, qrPassExpiryHours, dataRetentionDays, otpProvider } = body;

    if (autoApprove !== undefined) {
      await upsertSetting(SYSTEM_SETTING_KEYS.AUTO_APPROVE, autoApprove ? 'true' : 'false', 'Legacy auto-approve flag');
    }

    if (reviewEnabled !== undefined) {
      await upsertSetting(
        SYSTEM_SETTING_KEYS.REVIEW_ENABLED,
        reviewEnabled ? 'true' : 'false',
        'Require receptionist/host approval for public visitor registrations'
      );
    }

    if (qrPassExpiryHours !== undefined) {
      const hours = Number(qrPassExpiryHours);
      if (!Number.isFinite(hours) || hours < 1 || hours > 168) {
        return NextResponse.json({ error: 'QR pass validity must be between 1 and 168 hours.' }, { status: 400 });
      }
      await upsertSetting(
        SYSTEM_SETTING_KEYS.QR_PASS_EXPIRY_HOURS,
        String(Math.round(hours)),
        'Default validity window (in hours) for approved QR visitor passes'
      );
    }

    if (dataRetentionDays !== undefined) {
      const days = Number(dataRetentionDays);
      if (!Number.isFinite(days) || days < 7 || days > 3650) {
        return NextResponse.json({ error: 'Data retention days must be between 7 and 3650.' }, { status: 400 });
      }
      await upsertSetting(
        SYSTEM_SETTING_KEYS.DATA_RETENTION_DAYS,
        String(Math.round(days)),
        'Visitor data retention window in days'
      );
    }

    if (typeof otpProvider === 'string' && ['twilio', 'msg91', 'fast2sms'].includes(otpProvider)) {
      await upsertSetting(
        SYSTEM_SETTING_KEYS.OTP_PROVIDER,
        otpProvider,
        'Active SMS OTP provider'
      );
    }

    await recordAuditLog({
      actorUserId: authResult.userId,
      actorUsername: authResult.username,
      actorRole: authResult.role,
      action: 'SETTINGS_UPDATE',
      entityType: 'settings',
      entityId: 'system_settings',
      details: {
        reviewEnabled,
        qrPassExpiryHours,
        dataRetentionDays,
        otpProvider,
      },
      ipAddress: getClientIp(request.headers),
      userAgent: request.headers.get('user-agent'),
    });

    return NextResponse.json({ success: true, message: 'Settings saved successfully.' });
  } catch (error) {
    console.error('[API /api/admin/settings] POST Error:', (error as Error).message);
    return NextResponse.json({ error: 'Failed to save settings.' }, { status: 500 });
  }
}

async function upsertSetting(key: string, value: string, description: string) {
  const existing = await db.select().from(systemSettings).where(eq(systemSettings.key, key));
  if (existing.length > 0) {
    await db
      .update(systemSettings)
      .set({ value, updatedAt: new Date() })
      .where(eq(systemSettings.key, key));
  } else {
    await db.insert(systemSettings).values({ key, value, description });
  }
}
