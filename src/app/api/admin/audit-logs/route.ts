import { NextRequest, NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { auditLogs } from '@/storage/database/shared/schema';
import { requireAuth } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const authResult = requireAuth(request, ['admin']);
    if (authResult instanceof NextResponse) return authResult;

    const actionFilter = request.nextUrl.searchParams.get('action')?.trim();
    const limitParam = Math.min(200, Math.max(10, Number(request.nextUrl.searchParams.get('limit') || 100)));

    const rows = actionFilter && actionFilter !== 'ALL'
      ? await db
          .select()
          .from(auditLogs)
          .where(eq(auditLogs.action, actionFilter))
          .orderBy(desc(auditLogs.createdAt))
          .limit(limitParam)
      : await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(limitParam);

    return NextResponse.json(rows);
  } catch (error) {
    console.error('[API /api/admin/audit-logs] Error:', (error as Error).message);
    return NextResponse.json({ error: 'Failed to load audit logs.' }, { status: 500 });
  }
}
