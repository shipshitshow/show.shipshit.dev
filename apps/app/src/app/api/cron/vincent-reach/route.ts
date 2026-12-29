import { NextResponse } from 'next/server';
import { CRON_HEADERS as headers, refuseCron } from '@/lib/cron-auth';
import { logError } from '@/lib/logger';
import { syncVideoReach } from '@/lib/youtube/reach-sync';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * Daily thumbnail reach reports (impressions and CTR) of Vincent's personal
 * channel, into its own stored snapshot. A separate cron from the show's, so
 * neither one's failure or data touches the other. With the channel not
 * connected yet there is nothing to do, which is not a failed run.
 */
export async function GET(request: Request) {
  const refused = refuseCron(request);
  if (refused) return refused;

  try {
    const { channels, fetchedAt } = await syncVideoReach(new Date(), 'vincent');
    const failed = channels.filter((channel) => channel.status === 'failed');
    for (const channel of failed) {
      logError(
        'cron.vincent_reach_failed',
        new Error(channel.error ?? 'unknown'),
      );
    }
    return NextResponse.json(
      { channels, fetchedAt },
      { headers, status: failed.length > 0 ? 502 : 200 },
    );
  } catch (error) {
    logError('cron.vincent_reach_failed', error);
    return NextResponse.json(
      { error: 'The reach sync failed.' },
      { headers, status: 500 },
    );
  }
}
