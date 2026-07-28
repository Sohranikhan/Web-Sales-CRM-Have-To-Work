import { NextResponse } from 'next/server';
import { requireAuth, apiError } from '@/lib/api-utils';
import { metricsService } from '@/lib/services/metrics-service';
import { activityRepo } from '@/lib/repositories';
import { getQueueStats } from '@/lib/queue';

export async function GET(req: Request) {
  const { session, error } = await requireAuth();
  if (error) return error;

  try {
    const { searchParams } = new URL(req.url);
    const days = parseInt(searchParams.get('days') || '30', 10);

    const [stats, chartData, activity, queueStats] = await Promise.all([
      metricsService.getDashboardStats(),
      metricsService.getChartData(days),
      activityRepo.listRecent(15),
      getQueueStats().catch(() => ({})),
    ]);

    return NextResponse.json({
      ...stats,
      chartData,
      activity,
      queues: queueStats,
    });
  } catch (err) {
    return apiError('Failed to fetch dashboard data');
  }
}
