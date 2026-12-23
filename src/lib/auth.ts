import { db } from '@/lib/db';
import { users, hostContacts } from '@/storage/database/shared/schema';
import { eq, sql, count } from 'drizzle-orm';
import { USER_ROLE } from '@/lib/schema';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';

const TOKEN_SECRET = process.env.TOKEN_SECRET;
if (!TOKEN_SECRET) {
  console.error('[Auth] FATAL: TOKEN_SECRET environment variable is not configured.');
}
const EFFECTIVE_SECRET = TOKEN_SECRET || '__MISSING_TOKEN_SECRET__';
const TOKEN_EXPIRY_MS = 24 * 60 * 60 * 1000;

function signHmac(payload: string): string {
  return crypto.createHmac('sha256', EFFECTIVE_SECRET).update(payload).digest('hex');
}

function verifyHmac(base64Payload: string, providedSignature: string): boolean {
  const expected = crypto.createHmac('sha256', EFFECTIVE_SECRET).update(base64Payload).digest('hex');
  if (expected.length !== providedSignature.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(providedSignature, 'utf8'));
}

import { parseTokenBasic, hasPagePermission } from '@/lib/rbac';
export { parseTokenBasic, hasPagePermission };

const SALT_ROUNDS = 10;

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, SALT_ROUNDS);
}

export function verifyPassword(password: string, hashedPassword: string): boolean {
  if (hashedPassword.startsWith('$2a$') || hashedPassword.startsWith('$2b$')) {
    try {
      return bcrypt.compareSync(password, hashedPassword);
    } catch {
      return false;
    }
  }
  const legacyHash = Buffer.from(password).toString('base64');
  return legacyHash === hashedPassword;
}

export function generateToken(
  userId: number,
  username: string,
  name: string,
  role: string,
  mustChangePassword: boolean = false
): string {
  const payload = JSON.stringify({
    userId,
    username,
    name,
    role,
    mustChangePassword,
    timestamp: Date.now(),
  });
  const base64Payload = Buffer.from(payload).toString('base64');
  const signature = signHmac(base64Payload);
  return `${base64Payload}.${signature}`;
}

export function parseToken(token: string): {
  userId: number;
  username: string;
  name: string;
  role: string;
  mustChangePassword: boolean;
} | null {
  try {
    const lastDotIndex = token.lastIndexOf('.');
    if (lastDotIndex === -1) return null;

    const base64Payload = token.substring(0, lastDotIndex);
    const providedSignature = token.substring(lastDotIndex + 1);

    if (!verifyHmac(base64Payload, providedSignature)) {
      console.warn('[Auth] Token signature verification failed.');
      return null;
    }

    const data = JSON.parse(Buffer.from(base64Payload, 'base64').toString('utf-8'));
    if (Date.now() - data.timestamp > TOKEN_EXPIRY_MS) return null;

    return {
      userId: data.userId,
      username: data.username,
      name: data.name || data.username,
      role: data.role,
      mustChangePassword: data.mustChangePassword || false,
    };
  } catch {
    return null;
  }
}

export function isLegacyHash(hashed: string): boolean {
  return !hashed.startsWith('$2a$') && !hashed.startsWith('$2b$');
}

export async function verifyLogin(username: string, password: string) {
  try {
    const userList = await db.select().from(users).where(eq(users.username, username));
    if (userList.length === 0) return null;

    const user = userList[0];
    if (user.status !== 'active') return null;
    if (!verifyPassword(password, user.password)) return null;

    return {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
    };
  } catch (error) {
    console.error('Login verification failed:', error);
    return null;
  }
}

export async function getUserById(userId: number) {
  try {
    const userList = await db
      .select({
        id: users.id,
        username: users.username,
        name: users.name,
        role: users.role,
        status: users.status,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (userList.length === 0) return null;
    const user = userList[0];
    if (user.status !== 'active') return null;

    return {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
    };
  } catch (error) {
    console.error('Get user by ID failed:', error);
    return null;
  }
}



export function hasApiPermission(role: string, apiPath: string): boolean {
  if (role === 'admin') return true;

  const rolePermissions: Record<string, string[]> = {
    receptionist: [
      '/api/appointments',
      '/api/visitors/management-query',
      '/api/qr-pass',
      '/api/host-contacts',
      '/api/stats',
      '/api/auth/logout',
    ],
    security: [
      '/api/visitors/search',
      '/api/visit-records',
      '/api/qr-pass/verify',
      '/api/security/appointments',
      '/api/long-term-vehicles',
      '/api/stats',
      '/api/auth/logout',
    ],
    employee: ['/api/appointments', '/api/my-appointments', '/api/auth/logout'],
    visitor: ['/api/otp', '/api/visitors/register', '/api/visitors/status', '/api/auth/logout'],
  };

  const allowed = rolePermissions[role] || [];
  return allowed.some((path) => apiPath.startsWith(path));
}

export const ROLE_LABELS = {
  admin: 'Administrator',
  receptionist: 'Receptionist',
  security: 'Security Guard',
  employee: 'Host / Employee',
  visitor: 'Visitor',
} as const;

export async function createDefaultUsers() {
  try {
    const defaultUsers = [
      {
        username: 'admin',
        password: process.env.DEFAULT_ADMIN_PASSWORD || 'Admin@Identiqa2026',
        name: 'System Administrator',
        role: USER_ROLE.ADMIN,
        department: 'IT & Security',
        employeeId: 'IDQ-001',
      },
    ];

    for (const user of defaultUsers) {
      await db
        .insert(users)
        .values({
          username: user.username,
          password: hashPassword(user.password),
          name: user.name,
          role: user.role,
          department: user.department,
          employeeId: user.employeeId,
          status: 'active',
          mustChangePassword: false,
        })
        .onConflictDoNothing({ target: users.username });
    }

    // Seed default system settings idempotently
    await db.execute(sql`
      INSERT INTO system_settings (key, value, description)
      VALUES
        ('review_enabled', 'true', 'Require receptionist/host approval for public visitor registrations'),
        ('qr_pass_expiry_hours', '12', 'Default validity window (in hours) for approved QR visitor passes'),
        ('data_retention_days', '90', 'Visitor data retention window in days'),
        ('otp_provider', 'twilio', 'Active SMS OTP provider (twilio | msg91 | fast2sms)')
      ON CONFLICT (key) DO NOTHING
    `);

    // Seed sample host contacts only when table is empty
    const hostCount = await db.select({ value: count() }).from(hostContacts);
    if ((hostCount[0]?.value || 0) === 0) {
      await db.insert(hostContacts).values([
        { name: 'Aarav Sharma', department: 'Engineering', position: 'VP Engineering', createdBy: 'admin' },
        { name: 'Priya Nair', department: 'Human Resources', position: 'HR Manager', createdBy: 'admin' },
        { name: 'Rohan Verma', department: 'Operations', position: 'Operations Lead', createdBy: 'admin' },
        { name: 'Sneha Kulkarni', department: 'Sales & Partnerships', position: 'Enterprise Director', createdBy: 'admin' },
        { name: 'Vikram Patel', department: 'IT & Security', position: 'Security Architect', createdBy: 'admin' },
      ]);
    }

    console.log('[Auth] Default accounts and settings ensured.');
  } catch (error) {
    console.error('Failed to initialize default users/settings:', error);
  }
}

export function requireAuth(
  request: NextRequest,
  allowedRoles: string[] = ['admin']
):
  | { userId: number; username: string; name: string; role: string; mustChangePassword: boolean }
  | NextResponse {
  const token = request.cookies.get('auth-token')?.value;

  if (!token) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const userData = parseToken(token);
  if (!userData) {
    return NextResponse.json({ error: 'Session expired or invalid token' }, { status: 401 });
  }

  if (!allowedRoles.includes(userData.role)) {
    return NextResponse.json({ error: 'Forbidden: insufficient permissions' }, { status: 403 });
  }

  return userData;
}
