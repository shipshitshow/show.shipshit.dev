import { NextRequest, NextResponse } from 'next/server';
import { accountForChannel, VINCENT_CHANNEL_LABEL } from '@/lib/accounts';
import { isYouTubeAuthEnabled } from '@/lib/dev-tools';
import { logError, logEvent } from '@/lib/logger';
import { requireProducer, requireVincent } from '@/lib/producer-auth';
import {
  OAUTH_STATE_COOKIE,
  sanitizeNextPath,
  verifyOAuthState,
} from '@/lib/youtube/oauth-state';
import {
  fetchOwnChannelIds,
  findChannelMeta,
  getYouTubeOAuthConfig,
  getYouTubeOAuthRedirectUri,
  saveRefreshToken,
} from '@/lib/youtube/token';

function clearStateCookie(response: NextResponse): NextResponse {
  response.cookies.set(OAUTH_STATE_COOKIE, '', {
    httpOnly: true,
    maxAge: 0,
    path: '/api/auth/youtube',
    sameSite: 'lax',
  });
  return response;
}

/** Back to the connect screen with an error, on the account it came from. */
function connectScreen(
  request: NextRequest,
  error: string,
  state: { channel: string; next: string } | null,
): NextResponse {
  const url = new URL('/auth/youtube', request.nextUrl.origin);
  url.searchParams.set('error', error);
  if (state) url.searchParams.set('next', sanitizeNextPath(state.next, '/'));
  if (state?.channel === VINCENT_CHANNEL_LABEL)
    url.searchParams.set('channel', state.channel);
  return clearStateCookie(NextResponse.redirect(url));
}

export async function GET(request: NextRequest) {
  const producer = await requireProducer();
  if (!producer.ok) return producer.response;

  if (!isYouTubeAuthEnabled()) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const code = request.nextUrl.searchParams.get('code');
  const error = request.nextUrl.searchParams.get('error');
  const cookieNonce = request.cookies.get(OAUTH_STATE_COOKIE)?.value;
  const state = verifyOAuthState(
    request.nextUrl.searchParams.get('state'),
    cookieNonce,
  );

  // The browser that started the flow may have changed user since.
  if (state && accountForChannel(state.channel) === 'vincent') {
    const owner = await requireVincent();
    if (!owner.ok) return clearStateCookie(owner.response);
  }

  if (error) return connectScreen(request, error, state);

  // A missing/invalid state means the callback wasn't initiated by this browser
  // via /start — reject rather than trust an attacker-supplied code + channel.
  if (!code || !state) return connectScreen(request, 'invalid_callback', null);

  const channel = findChannelMeta(state.channel);
  if (!channel) return connectScreen(request, 'unknown_channel', null);

  const { clientId, clientSecret } = getYouTubeOAuthConfig();
  const redirectUri = getYouTubeOAuthRedirectUri(request.nextUrl.origin);

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      grant_type: 'authorization_code',
      redirect_uri: redirectUri,
    }),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    method: 'POST',
  });

  const body = (await tokenRes.json()) as {
    access_token?: string;
    refresh_token?: string;
    error?: string;
    error_description?: string;
  };

  if (!tokenRes.ok || !body.refresh_token || !body.access_token) {
    return connectScreen(
      request,
      body.error_description || body.error || 'token_exchange_failed',
      state,
    );
  }

  // Google lets the user pick any of their channels, so check which one the
  // token is for before storing it. The rejected token is left alone: revoking
  // it would also revoke this Google account's other channels here.
  let ownIds: string[];
  try {
    ownIds = await fetchOwnChannelIds(body.access_token);
  } catch (failure) {
    logError('oauth.channel_check_failed', failure, { target: state.channel });
    return connectScreen(request, 'channel_check_failed', state);
  }
  if (!ownIds.includes(channel.id))
    return connectScreen(request, 'wrong_channel', state);

  await saveRefreshToken(state.channel, body.refresh_token);
  logEvent('oauth.connected', {
    producerUserId: producer.userId,
    provider: 'youtube',
    target: state.channel,
  });

  const nextPath = sanitizeNextPath(state.next, '/');
  return clearStateCookie(
    NextResponse.redirect(new URL(nextPath, request.nextUrl.origin)),
  );
}
