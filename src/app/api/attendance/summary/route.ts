import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { ApiResponse, AttendanceSummary } from '@/types';

// 대시보드 상단 요약 통계: 행 데이터를 내려받지 않고 DB count만 사용
export async function GET(): Promise<NextResponse<ApiResponse<AttendanceSummary>>> {
  try {
    const [usersRes, eventsRes, attendRes] = await Promise.all([
      supabase.from('users').select('id', { count: 'exact', head: true }),
      supabase.from('events').select('id', { count: 'exact', head: true }),
      supabase
        .from('attendance')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'ATTEND'),
    ]);

    const error = usersRes.error || eventsRes.error || attendRes.error;
    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    const totalUsers = usersRes.count || 0;
    const totalEvents = eventsRes.count || 0;
    const totalAttend = attendRes.count || 0;
    const denominator = totalUsers * totalEvents;

    return NextResponse.json({
      success: true,
      data: {
        total_users: totalUsers,
        total_events: totalEvents,
        total_attend: totalAttend,
        attend_percentage: denominator > 0 ? Math.round((totalAttend / denominator) * 100) : 0,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: String(error) },
      { status: 500 }
    );
  }
}
