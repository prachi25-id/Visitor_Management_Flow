import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import {
  appointments,
  visitors,
  VISITOR_TYPE_CONFIG,
  APPOINTMENT_STATUS,
} from '@/storage/database/shared/schema';
import { normalizeIndianMobile, maskPhoneNumber } from '@/lib/phone';
import { consumeApprovedOtpProof } from '@/lib/otp/service';
import { checkBlacklist } from '@/lib/blacklist';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { recordAuditLog } from '@/lib/audit';

export const dynamic = 'force-dynamic';

const MAX_PHOTO_CHARS = 2 * 1024 * 1024; // ~2MB base64 data URI limit
const ALLOWED_PHOTO_PREFIXES = [
  'data:image/jpeg;base64,',
  'data:image/jpg;base64,',
  'data:image/png;base64,',
  'data:image/webp;base64,',
];

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function maskIdNumber(raw: string): string {
  const cleaned = raw.trim();
  if (cleaned.length <= 4) return '****';
  return `${'*'.repeat(cleaned.length - 4)}${cleaned.slice(-4)}`;
}

export async function POST(request: NextRequest) {
  const clientIp = getClientIp(request.headers);
  const userAgent = request.headers.get('user-agent');

  try {
    // IP rate limit for registration submissions
    const ipRate = checkRateLimit('visitor:register:ip', clientIp, 15, 60 * 60 * 1000);
    if (!ipRate.allowed) {
      return NextResponse.json(
        { error: `Too many registration requests. Try again in ${ipRate.retryAfterSeconds}s.` },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON request payload.' }, { status: 400 });
    }

    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const mobileInput = typeof body.mobileNumber === 'string' ? body.mobileNumber.trim() : '';
    const verificationToken =
      typeof body.verificationToken === 'string' ? body.verificationToken.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim() : '';
    const company = typeof body.company === 'string' ? body.company.trim() : '';
    const personToMeet = typeof body.personToMeet === 'string' ? body.personToMeet.trim() : '';
    const department = typeof body.department === 'string' ? body.department.trim() : '';
    const purposeOfVisit = typeof body.purposeOfVisit === 'string' ? body.purposeOfVisit.trim() : '';
    const visitorType = typeof body.visitorType === 'string' && body.visitorType.trim()
      ? body.visitorType.trim()
      : 'customer';
    const expectedDateStr =
      typeof body.expectedArrivalDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.expectedArrivalDate)
        ? body.expectedArrivalDate
        : new Date().toISOString().slice(0, 10);
    const expectedTimeStr =
      typeof body.expectedArrivalTime === 'string' && body.expectedArrivalTime.trim()
        ? body.expectedArrivalTime.trim()
        : new Date().toTimeString().slice(0, 5);
    const photoData = typeof body.photoData === 'string' ? body.photoData.trim() : '';
    const idProofType = typeof body.idProofType === 'string' ? body.idProofType.trim() : '';
    const idProofNumber = typeof body.idProofNumber === 'string' ? body.idProofNumber.trim() : '';
    const notes = typeof body.notes === 'string' ? body.notes.trim() : '';

    // Required fields validation
    if (!fullName || fullName.length < 2 || fullName.length > 120) {
      return NextResponse.json({ error: 'Please enter a valid full name (2-120 characters).' }, { status: 400 });
    }
    if (!company) {
      return NextResponse.json({ error: 'Company / organization is required.' }, { status: 400 });
    }
    if (!personToMeet) {
      return NextResponse.json({ error: 'Person to meet is required.' }, { status: 400 });
    }
    if (!department) {
      return NextResponse.json({ error: 'Department is required.' }, { status: 400 });
    }
    if (!purposeOfVisit) {
      return NextResponse.json({ error: 'Purpose of visit is required.' }, { status: 400 });
    }
    if (email && !isValidEmail(email)) {
      return NextResponse.json({ error: 'Please provide a valid email address.' }, { status: 400 });
    }

    // Validate mobile number -> E.164
    const phoneValidation = normalizeIndianMobile(mobileInput);
    if (!phoneValidation.valid || !phoneValidation.e164) {
      return NextResponse.json(
        { error: phoneValidation.error || 'Invalid mobile number.' },
        { status: 400 }
      );
    }
    const phoneE164 = phoneValidation.e164;

    // Validate optional photograph safely
    if (photoData) {
      if (photoData.length > MAX_PHOTO_CHARS) {
        return NextResponse.json({ error: 'Photograph exceeds maximum size (2 MB).' }, { status: 400 });
      }
      const lowerPhoto = photoData.toLowerCase();
      if (!ALLOWED_PHOTO_PREFIXES.some((prefix) => lowerPhoto.startsWith(prefix))) {
        return NextResponse.json(
          { error: 'Invalid photograph format. Only JPEG, PNG, or WebP images are allowed.' },
          { status: 400 }
        );
      }
    }

    // Check blacklist (ID proof or phone)
    if (idProofNumber) {
      const blacklistedById = await checkBlacklist(idProofNumber);
      if (blacklistedById) {
        return NextResponse.json(
          { error: 'Registration blocked by security policy. Please contact reception.', blacklisted: true },
          { status: 403 }
        );
      }
    }

    // Prevent duplicate active registration for same mobile on same visit date
    const [y, m, d] = expectedDateStr.split('-').map(Number);
    const visitDateUtc = new Date(Date.UTC(y, m - 1, d, 0, 0, 0));
    const nextDayUtc = new Date(visitDateUtc.getTime() + 24 * 60 * 60 * 1000);

    const existingActive = await db
      .select({ id: appointments.id, visitorCode: appointments.visitorCode, status: appointments.status })
      .from(appointments)
      .where(
        and(
          eq(appointments.visitorPhone, phoneE164),
          sql`${appointments.appointmentDate} >= ${visitDateUtc}`,
          sql`${appointments.appointmentDate} < ${nextDayUtc}`,
          inArray(appointments.status, [
            APPOINTMENT_STATUS.PENDING_APPROVAL,
            APPOINTMENT_STATUS.APPROVED,
            APPOINTMENT_STATUS.CHECKED_IN,
            'pending',
            'scheduled',
            'checked_in',
          ])
        )
      )
      .limit(1);

    if (existingActive.length > 0) {
      return NextResponse.json(
        {
          error: `An active visit registration (${existingActive[0].visitorCode}) already exists for this mobile number on ${expectedDateStr}.`,
          duplicate: true,
          visitorCode: existingActive[0].visitorCode,
          status: existingActive[0].status,
        },
        { status: 409 }
      );
    }

    // CRITICAL SECURITY CHECK: Server-side OTP verification + replay protection.
    // Never trust client-supplied `verified=true`!
    const otpCheck = await consumeApprovedOtpProof(phoneE164, verificationToken);
    if (!otpCheck.valid) {
      await recordAuditLog({
        action: 'VISITOR_REGISTER_BLOCKED_OTP',
        entityType: 'appointment',
        entityId: maskPhoneNumber(phoneE164),
        details: { reason: otpCheck.reason },
        ipAddress: clientIp,
        userAgent,
      });
      return NextResponse.json(
        {
          error: otpCheck.reason || 'Mobile OTP verification is required before registration.',
          otpRequired: true,
        },
        { status: 403 }
      );
    }

    // Generate visitor reference code atomically
    const dateCompact = expectedDateStr.replace(/-/g, '');
    const seqResult = await db.execute(sql`
      INSERT INTO visitor_code_sequences (date, last_seq)
      VALUES (${expectedDateStr}::date, 1)
      ON CONFLICT (date)
      DO UPDATE SET last_seq = visitor_code_sequences.last_seq + 1
      RETURNING last_seq
    `);
    const seq = Number(seqResult.rows[0]?.last_seq || 1);
    const visitorCode = `IDQ${dateCompact}${String(seq).padStart(3, '0')}`;

    const maskedId = idProofNumber ? maskIdNumber(idProofNumber) : `MOB_${phoneE164.slice(-4)}_${Date.now()}`;
    const typeConfig = VISITOR_TYPE_CONFIG[visitorType] || VISITOR_TYPE_CONFIG.customer;
    const visitorCategory = typeConfig.category || 'business';

    const statusLookupToken = crypto.randomBytes(24).toString('base64url');
    const statusLookupTokenHash = crypto.createHash('sha256').update(statusLookupToken).digest('hex');

    const [hh, mm] = expectedTimeStr.split(':').map((n: string) => Number(n) || 0);
    const expectedArrivalAt = new Date(Date.UTC(y, m - 1, d, hh, mm, 0));

    // Create visitor record (ALWAYS PENDING_APPROVAL)
    const [newVisitor] = await db
      .insert(visitors)
      .values({
        name: fullName,
        idCard: maskedId,
        phone: phoneE164,
        email: email || null,
        company,
        department,
        visitPurpose: purposeOfVisit,
        visitObject: personToMeet,
        visitDate: visitDateUtc,
        status: APPOINTMENT_STATUS.PENDING_APPROVAL,
        phoneVerified: true,
        photoData: photoData || null,
        visitorType,
        visitorCategory,
        totalVisitors: 1,
        notes: notes || null,
      })
      .returning({ id: visitors.id });

    // Create appointment record (ALWAYS PENDING_APPROVAL — never auto-approved, no QR generated)
    const [newAppointment] = await db
      .insert(appointments)
      .values({
        visitorCode,
        visitorId: newVisitor.id,
        visitorName: fullName,
        visitorIdCard: maskedId,
        visitorPhone: phoneE164,
        visitorEmail: email || null,
        visitorCount: 1,
        visitorType,
        visitorCategory,
        company,
        department,
        visitObject: personToMeet,
        visitPurpose: purposeOfVisit,
        appointmentDate: visitDateUtc,
        appointmentTime: expectedTimeStr,
        expectedArrivalAt,
        needMeal: false,
        status: APPOINTMENT_STATUS.PENDING_APPROVAL,
        applicantId: 'visitor',
        applicantName: fullName,
        createdBy: 'visitor',
        phoneVerified: true,
        phoneVerifiedAt: new Date(),
        visitorPhoto: photoData || null,
        idProofType: idProofType || null,
        statusLookupTokenHash,
        notes: notes || null,
      })
      .returning({
        id: appointments.id,
        visitorCode: appointments.visitorCode,
        visitorName: appointments.visitorName,
        company: appointments.company,
        department: appointments.department,
        visitObject: appointments.visitObject,
        visitPurpose: appointments.visitPurpose,
        appointmentDate: appointments.appointmentDate,
        appointmentTime: appointments.appointmentTime,
        status: appointments.status,
        phoneVerified: appointments.phoneVerified,
        createdAt: appointments.createdAt,
      });

    await recordAuditLog({
      action: 'VISITOR_REGISTER',
      entityType: 'appointment',
      entityId: newAppointment.id,
      details: {
        visitorCode,
        maskedPhone: maskPhoneNumber(phoneE164),
        company,
        department,
        status: APPOINTMENT_STATUS.PENDING_APPROVAL,
      },
      ipAddress: clientIp,
      userAgent,
    });

    return NextResponse.json(
      {
        success: true,
        status: APPOINTMENT_STATUS.PENDING_APPROVAL,
        visitorCode,
        statusLookupToken,
        appointment: newAppointment,
        message: 'Registration submitted successfully. Receptionist approval is pending before your QR visitor pass is issued.',
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('[API /api/visitors/register] Error:', (error as Error).message);
    return NextResponse.json(
      { error: 'Unable to submit visitor registration. Please try again.' },
      { status: 500 }
    );
  }
}
