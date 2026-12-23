import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { users } from '@/storage/database/shared/schema';
import { desc, eq } from 'drizzle-orm';
import { parseToken, getUserById, hashPassword } from '@/lib/auth';
import { cookies } from 'next/headers';
import { recordAuditLog } from '@/lib/audit';
import { getClientIp } from '@/lib/rate-limit';

const ALLOWED_ROLES = new Set(['admin']);

export async function GET() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('auth-token')?.value;
    if (!token) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });

    const userData = parseToken(token);
    if (!userData) return NextResponse.json({ error: 'Session expired' }, { status: 401 });

    const user = await getUserById(userData.userId);
    if (!user || user.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const allUsers = await db
      .select({
        id: users.id,
        username: users.username,
        name: users.name,
        email: users.email,
        role: users.role,
        status: users.status,
        employeeId: users.employeeId,
        department: users.department,
        phone: users.phone,
        mustChangePassword: users.mustChangePassword,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.role, 'admin'))
      .orderBy(desc(users.createdAt));

    return NextResponse.json(allUsers);
  } catch (error) {
    console.error('[API /api/admin/users] GET failed:', (error as Error).message);
    return NextResponse.json({ error: 'Failed to load users.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('auth-token')?.value;
    if (!token) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });

    const userData = parseToken(token);
    if (!userData) return NextResponse.json({ error: 'Session expired' }, { status: 401 });

    const currentUser = await getUserById(userData.userId);
    if (!currentUser || currentUser.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await request.json().catch(() => null);
    if (!body) return NextResponse.json({ error: 'Invalid payload.' }, { status: 400 });

    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const employeeId = typeof body.employeeId === 'string' ? body.employeeId.trim() : '';
    const finalUsername = username || employeeId;
    const finalEmployeeId = employeeId || username;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim() : null;
    const department = typeof body.department === 'string' ? body.department.trim() : null;
    const phone = typeof body.phone === 'string' ? body.phone.trim() : null;
    const requestedRole = typeof body.role === 'string' ? body.role : 'admin';
    if (!ALLOWED_ROLES.has(requestedRole)) {
      return NextResponse.json({ error: 'Only Administrator accounts can be created.' }, { status: 400 });
    }
    const role = requestedRole;
    const rawPassword = typeof body.password === 'string' && body.password.trim() ? body.password.trim() : '';

    if (!finalUsername || !name) {
      return NextResponse.json({ error: 'Username / Employee ID and Full Name are required.' }, { status: 400 });
    }
    if (!rawPassword || rawPassword.length < 8) {
      return NextResponse.json({ error: 'Initial password must be at least 8 characters.' }, { status: 400 });
    }

    const existing = await db.select({ id: users.id }).from(users).where(eq(users.username, finalUsername));
    if (existing.length > 0) {
      return NextResponse.json({ error: 'Username already exists.' }, { status: 409 });
    }

    const [created] = await db
      .insert(users)
      .values({
        username: finalUsername,
        name,
        email,
        role,
        password: hashPassword(rawPassword),
        employeeId: finalEmployeeId,
        department,
        phone,
        status: 'active',
        mustChangePassword: Boolean(body.mustChangePassword ?? false),
      })
      .returning({
        id: users.id,
        username: users.username,
        name: users.name,
        email: users.email,
        role: users.role,
        status: users.status,
        employeeId: users.employeeId,
        department: users.department,
        phone: users.phone,
        createdAt: users.createdAt,
      });

    await recordAuditLog({
      actorUserId: currentUser.id,
      actorUsername: currentUser.username,
      actorRole: currentUser.role,
      action: 'USER_CREATE',
      entityType: 'user',
      entityId: created.id,
      details: { username: created.username, role: created.role },
      ipAddress: getClientIp(request.headers),
      userAgent: request.headers.get('user-agent'),
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error('[API /api/admin/users] POST failed:', (error as Error).message);
    return NextResponse.json({ error: 'Failed to create user.' }, { status: 500 });
  }
}
