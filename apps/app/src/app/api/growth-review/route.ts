import { NextResponse } from 'next/server';
import { buildGrowthReview } from '@/lib/growth-review';
import { requireProducer } from '@/lib/producer-auth';
import { readVideoReach } from '@/lib/video-reach-store';
import { readVideoStatsHistory } from '@/lib/video-stats-history-store';
import { readVideoStats } from '@/lib/video-stats-store';

export async function GET() {
  const producer = await requireProducer();
  if (!producer.ok) return producer.response;

  const [stats, history, reach] = await Promise.all([
    readVideoStats(),
    readVideoStatsHistory(),
    readVideoReach(),
  ]);

  const report = buildGrowthReview({
    history,
    reach,
    statsFetchedAt: stats?.fetchedAt ?? null,
    videos: stats?.videos ?? {},
  });

  return NextResponse.json(report, {
    headers: { 'Cache-Control': 'private, max-age=120' },
  });
}
