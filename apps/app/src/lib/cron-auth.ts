import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';

export const CRON_HEADERS = { 'Cache-Control': 'no-store' };

/**
 * Refuses a cron call without `Authorization: Bearer $CRON_SECRET`, and every
 * call while CRON_SECRET is unset. Null when the call may run.
 */
export function refuseCron(request: Request): NextResponse | null {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: 'CRON_SECRET is not set.' },
      { headers: CRON_HEADERS, status: 503 },
    );
  }
  const given = Buffer.from(request.headers.get('authorization') ?? '');
  const expected = Buffer.from(`Bearer ${secret}`);
  if (given.length === expected.length && timingSafeEqual(given, expected))
    return null;
  return NextResponse.json(
    { error: 'Unauthorized.' },
    { headers: CRON_HEADERS, status: 401 },
  );
}
