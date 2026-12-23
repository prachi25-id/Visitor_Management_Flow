import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { users } from '@/storage/database/shared/schema';
import { eq } from 'drizzle-orm';
import { parseToken, getUserById } from '@/lib/auth';
import { cookies } from 'next/headers';
import { recordAuditLog } from '@/lib/audit';
import { getClientIp } from '@/lib/rate-limit';

const ALLOWED_ROLES = new Set(['admin', 'receptionist', 'security', 'employee']);

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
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

    const { id } = await params;
    const userId = parseInt(id, 10);
    if (Number.isNaN(userId)) {
      return NextResponse.json({ error: 'Invalid user ID' }, { status: 400 });
    }

    const existing = await db.select().from(users).where(eq(users.id, userId));
    if (existing.length === 0) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const body = await request.json().catch(() => null);
    if (!body) return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });

    const nextRole =
      typeof body.role === 'string' && ALLOWED_ROLES.has(body.role) ? body.role : existing[0].role;
    const nextStatus =
      body.status === 'active' || body.status === 'inactive' ? body.status : existing[0].status;

    if (existing[0].username === 'admin' && (nextRole !== 'admin' || nextStatus !== 'active')) {
      return NextResponse.json(
        { error: 'Primary administrator role and active status cannot be disabled.' },
        { status: 400 }
      );
    }

    await db
      .update(users)
      .set({
        name: typeof body.name === 'string' && body.name.trim() ? body.name.trim() : existing[0].name,
        role: nextRole,
        status: nextStatus,
        employeeId: body.employeeId ?? existing[0].employeeId,
        department: body.department ?? existing[0].department,
        phone: body.phone ?? existing[0].phone,
        email: body.email ?? existing[0].email,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId));

    await recordAuditLog({
      actorUserId: currentUser.id,
      actorUsername: currentUser.username,
      actorRole: currentUser.role,
      action: 'USER_UPDATE',
      entityType: 'user',
      entityId: userId,
      details: { role: nextRole, status: nextStatus },
      ipAddress: getClientIp(request.headers),
      userAgent: request.headers.get('user-agent'),
    });

    return NextResponse.json({ success: true, message: 'User updated successfully.' });
  } catch (error) {
    console.error('[API /api/admin/users/[id]] PUT failed:', (error as Error).message);
    return NextResponse.json({ error: 'Failed to update user.' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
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

    const { id } = await params;
    const userId = parseInt(id, 10);
    if (Number.isNaN(userId)) {
      return NextResponse.json({ error: 'Invalid user ID' }, { status: 400 });
    }

    if (userId === userData.userId) {
      return NextResponse.json({ error: 'Cannot delete the currently logged-in account.' }, { status: 400 });
    }

    const target = await db.select().from(users).where(eq(users.id, userId));
    if (target.length === 0) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }
    if (target[0].username === 'admin') {
      return NextResponse.json({ error: 'Primary administrator account cannot be deleted.' }, { status: 400 });
    }

    await db.delete(users).where(eq(users.id, userId));

    await recordAuditLog({
      actorUserId: currentUser.id,
      actorUsername: currentUser.username,
      actorRole: currentUser.role,
      action: 'USER_DELETE',
      entityType: 'user',
      entityId: userId,
      details: { deletedUsername: target[0].username },
      ipAddress: getClientIp(request.headers),
      userAgent: request.headers.get('user-agent'),
    });

    return NextResponse.json({ success: true, message: 'User deleted.' });
  } catch (error) {
    console.error('[API /api/admin/users/[id]] DELETE failed:', (error as Error).message);
    return NextResponse.json({ error: 'Failed to delete user.' }, { status: 500 });
  }
}
