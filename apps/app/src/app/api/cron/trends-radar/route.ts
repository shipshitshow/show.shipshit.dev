import { NextResponse } from 'next/server';
import { CRON_HEADERS as headers, refuseCron } from '@/lib/cron-auth';
import { logError } from '@/lib/logger';
import { refreshTrendRadar } from '@/lib/trend-radar';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * Scheduled trend radar refresh (every 6 hours via Vercel Cron).
 * Snapshots HN, Reddit, Watchlist RSS, GitHub, YouTube, and X so velocity
 * deltas accumulate and `/prep/sources` loads instantly without quota burn.
 */
export async function GET(request: Request) {
  const refused = refuseCron(request);
  if (refused) return refused;

  try {
    const response = await refreshTrendRadar();
    return NextResponse.json(
      {
        fetchedAt: response.fetchedAt,
        items: response.items.length,
        sources: response.sources,
      },
      { headers },
    );
  } catch (error) {
    logError('cron.trends_radar_failed', error);
    return NextResponse.json(
      { error: 'The trend radar sync failed.' },
      { headers, status: 500 },
    );
  }
}
