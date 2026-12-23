import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { appointments, visitRecords } from '@/storage/database/shared/schema';
import { vehicles } from '@/lib/schema';
import { eq } from 'drizzle-orm';
import { requireAuth } from '@/lib/auth';

// DELETE - 删除访客记录（管理员删除异常数据）
export async function DELETE(request: NextRequest) {
  try {
    const authResult = requireAuth(request, ['admin']);
    if (authResult instanceof NextResponse) return authResult;

    const { searchParams } = new URL(request.url);
    const visitorId = searchParams.get('id');
    const reason = searchParams.get('reason') || '管理员删除异常数据';

    if (!visitorId) {
      return NextResponse.json({ error: '缺少访客ID' }, { status: 400 });
    }

    const idNum = parseInt(visitorId);
    const isLongTerm = idNum < 0;
    const absId = Math.abs(idNum);

    if (isLongTerm) {
      await db.delete(visitRecords).where(eq(visitRecords.id, absId));
      return NextResponse.json({ success: true, message: '长约签到记录已删除' });
    }

    const appointmentInfo = await db
      .select()
      .from(appointments)
      .where(eq(appointments.id, idNum))
      .limit(1);

    if (appointmentInfo.length === 0) {
      return NextResponse.json({ error: '访客记录不存在' }, { status: 404 });
    }

    const records = await db
      .select()
      .from(visitRecords)
      .where(eq(visitRecords.appointmentId, idNum));

    const isAbnormal = records.some(r => r.checkInTime && !r.checkOutTime);

    if (records.length > 0) {
      await db.delete(visitRecords).where(eq(visitRecords.appointmentId, idNum));
    }

    try {
      await db.delete(vehicles).where(eq(vehicles.appointmentId, idNum));
    } catch (e) {
      console.error('删除车辆信息失败（非关键）:', e);
    }

    await db.delete(appointments).where(eq(appointments.id, idNum));

    return NextResponse.json({
      success: true,
      message: '删除成功',
      isAbnormal,
    });
  } catch (error) {
    console.error('删除访客失败:', error);
    return NextResponse.json({ error: '删除访客失败' }, { status: 500 });
  }
}
