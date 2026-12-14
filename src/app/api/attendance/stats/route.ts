import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { ApiResponse, AttendanceStats } from '@/types';

export async function GET(request: NextRequest): Promise<NextResponse<ApiResponse<AttendanceStats[]>>> {
  try {
    const eventId = request.nextUrl.searchParams.get('eventId');
    const limitParam = parseInt(request.nextUrl.searchParams.get('limit') || '', 10);
    const limit = Number.isNaN(limitParam) || limitParam <= 0 ? null : limitParam;

    // 사용자 수만 조회 (행 데이터 없이 count만)
    const { count: userCount, error: usersError } = await supabase
      .from('users')
      .select('id', { count: 'exact', head: true });

    if (usersError) {
      return NextResponse.json({ success: false, error: usersError.message }, { status: 500 });
    }

    const totalUsers = userCount || 0;

    // 일정 조회 (최신순, limit 지정 시 해당 개수만)
    let eventsQuery = supabase
      .from('events')
      .select('id, title, event_date')
      .order('event_date', { ascending: false });

    if (eventId) {
      eventsQuery = eventsQuery.eq('id', eventId);
    }

    if (limit) {
      eventsQuery = eventsQuery.limit(limit);
    }

    const { data: eventsData, error: eventsError } = await eventsQuery;

    if (eventsError || !eventsData) {
      return NextResponse.json(
        { success: false, error: eventsError?.message || '데이터를 조회할 수 없습니다.' },
        { status: 500 }
      );
    }

    if (eventsData.length === 0) {
      return NextResponse.json({ success: true, data: [] });
    }

    // 조회한 일정의 출석 데이터만 조회
    // (Supabase 기본 최대 1000행 제한이 있어 페이지 단위로 끝까지 조회)
    const eventIds = eventsData.map((e) => e.id);
    const PAGE_SIZE = 1000;
    const attendanceData: { event_id: string; status: string }[] = [];

    for (let from = 0; ; from += PAGE_SIZE) {
      const { data, error } = await supabase
        .from('attendance')
        .select('event_id, status')
        .in('event_id', eventIds)
        .order('id', { ascending: true })
        .range(from, from + PAGE_SIZE - 1);

      if (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
      }

      attendanceData.push(...(data || []));
      if (!data || data.length < PAGE_SIZE) break;
    }

    // 통계 계산
    const stats: AttendanceStats[] = eventsData.map((event) => {
      const eventAttendance = attendanceData.filter((a) => a.event_id === event.id);
      const attendCount = eventAttendance.filter((a) => a.status === 'ATTEND').length;
      const opposeCount = eventAttendance.filter((a) => a.status === 'OPPOSE').length;
      const attendPercentage = totalUsers > 0 ? Math.round((attendCount / totalUsers) * 100) : 0;

      return {
        event_id: event.id,
        event_title: event.title,
        event_date: event.event_date,
        total_users: totalUsers,
        attend_count: attendCount,
        oppose_count: opposeCount,
        attend_percentage: attendPercentage,
      };
    });

    return NextResponse.json({ success: true, data: stats });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: String(error) },
      { status: 500 }
    );
  }
}
