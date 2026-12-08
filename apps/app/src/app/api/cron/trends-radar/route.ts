import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { logError } from '@/lib/logger';
import { refreshTrendRadar } from '@/lib/trend-radar';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const headers = { 'Cache-Control': 'no-store' };

function authorized(request: Request, secret: string): boolean {
  const given = Buffer.from(request.headers.get('authorization') ?? '');
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Scheduled trend radar refresh (every 6 hours via Vercel Cron).
 * Snapshots HN, Reddit, Watchlist RSS, GitHub, YouTube, and X so velocity
 * deltas accumulate and `/prep/sources` loads instantly without quota burn.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: 'CRON_SECRET is not set.' },
      { headers, status: 503 },
    );
  }
  if (!authorized(request, secret)) {
    return NextResponse.json(
      { error: 'Unauthorized.' },
      { headers, status: 401 },
    );
  }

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
