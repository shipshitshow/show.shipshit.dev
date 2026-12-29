import { type NextRequest, NextResponse } from 'next/server';
import { accountForChannel } from '@/lib/accounts';
import { isYouTubeAuthEnabled } from '@/lib/dev-tools';
import { requireProducer, requireVincent } from '@/lib/producer-auth';
import { getYouTubeAuthStatus } from '@/lib/youtube/token';

/** Connection status of the show, or of the account `?channel=` belongs to. */
export async function GET(request: NextRequest) {
  const producer = await requireProducer();
  if (!producer.ok) return producer.response;

  const account = accountForChannel(
    request.nextUrl.searchParams.get('channel') ?? '',
  );
  if (account === 'vincent') {
    const owner = await requireVincent();
    if (!owner.ok) return owner.response;
  }

  if (!isYouTubeAuthEnabled()) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  try {
    const status = await getYouTubeAuthStatus(account);
    return NextResponse.json(status, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    // A misconfigured client id/secret (or transient refresh failure) must not
    // 500 the status probe — report it as needing reauth instead.
    const message =
      error instanceof Error ? error.message : 'Failed to read YouTube status';
    return NextResponse.json(
      {
        channelLabelsNeedingAuth: [],
        connected: false,
        error: message,
        status: 'reauth_required',
      },
      { headers: { 'Cache-Control': 'no-store' }, status: 200 },
    );
  }
}
