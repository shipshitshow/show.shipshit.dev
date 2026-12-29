'use client';

import {
  Button,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@shipshitshow/ui';
import { useQuery } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { accountForChannel, VINCENT_CHANNEL_LABEL } from '@/lib/accounts';
import { parseJsonResponse } from '@/lib/parse-json-response';
import type { YouTubeAuthStatus } from '@/lib/youtube/types';

interface YouTubeAuthConfigResponse {
  redirectUri: string;
}

/** Our own callback errors, in words. Google's are shown as they come. */
const ERROR_TEXT: Record<string, string> = {
  channel_check_failed:
    'Google signed you in, but YouTube did not say which channel it was. Nothing was saved. Try again.',
  wrong_channel:
    'You picked a different YouTube channel, so nothing was saved. Try again and pick the channel named below.',
};

export function YouTubeAuthPageClient() {
  const searchParams = useSearchParams();
  const personal =
    accountForChannel(searchParams.get('channel') ?? '') === 'vincent';
  const fallbackLabel = personal ? VINCENT_CHANNEL_LABEL : 'main';
  const router = useRouter();
  const next = searchParams.get('next') || '/';
  const error = searchParams.get('error');
  const [starting, setStarting] = useState(false);
  const [chosenChannel, setSelectedChannel] = useState<string | null>(null);

  const statusQuery = useQuery({
    queryFn: async ({ signal }): Promise<YouTubeAuthStatus> => {
      try {
        const res = await fetch(
          personal
            ? `/api/auth/youtube/status?channel=${VINCENT_CHANNEL_LABEL}`
            : '/api/auth/youtube/status',
          {
            cache: 'no-store',
            signal,
          },
        );
        const data = await parseJsonResponse<YouTubeAuthStatus>(res);
        // Already connected: nothing to fix here, go where the user was headed.
        if (data.connected) router.replace(next);
        return data;
      } catch (failure) {
        if (signal.aborted) throw failure;
        return {
          channelLabelsNeedingAuth: [fallbackLabel],
          connected: false,
          status: 'reauth_required',
        };
      }
    },
    queryKey: ['youtube-auth', 'status', fallbackLabel, next],
  });
  const status = statusQuery.data ?? null;
  const selectedChannel =
    chosenChannel ?? status?.channelLabelsNeedingAuth[0] ?? fallbackLabel;

  const configQuery = useQuery({
    queryFn: async ({ signal }): Promise<string | null> => {
      try {
        const res = await fetch('/api/auth/youtube/config', {
          cache: 'no-store',
          signal,
        });
        const data = await parseJsonResponse<YouTubeAuthConfigResponse>(res);
        return data.redirectUri;
      } catch (failure) {
        if (signal.aborted) throw failure;
        return null;
      }
    },
    queryKey: ['youtube-auth', 'config'],
  });
  const redirectUri = configQuery.data ?? null;

  const channelOptions = useMemo(() => {
    const options = new Set(
      personal ? [VINCENT_CHANNEL_LABEL] : ['main', 'clips'],
    );
    for (const label of status?.channelLabelsNeedingAuth ?? []) {
      options.add(label);
    }
    return Array.from(options);
  }, [personal, status]);

  const channelToReconnect = selectedChannel;

  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <div className="rounded-2xl border border-surface-border bg-surface-card p-8 shadow-[0_24px_80px_rgba(0,0,0,0.25)]">
        <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-text-muted">
          YouTube OAuth
        </p>
        <h1 className="mt-3 text-2xl font-bold text-text-primary">
          {personal
            ? 'Connect @vincentshipsit'
            : 'YouTube access needs to be reconnected'}
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-text-secondary">
          {personal
            ? 'Sign in with Google and pick the @vincentshipsit channel. Any other channel is refused. The show keeps its own connection.'
            : 'The stored refresh token expired or was revoked. Until it is fixed, the app blocks navigation and sends you back through Google OAuth.'}
        </p>

        {error ? (
          <div className="mt-5 rounded-xl border border-accent-red/20 bg-accent-red/5 px-4 py-3 text-sm text-text-primary">
            {ERROR_TEXT[error] ?? `OAuth returned an error: ${error}`}
          </div>
        ) : null}

        {error === 'redirect_uri_mismatch' ? (
          <div className="mt-5 rounded-xl border border-yellow-500/20 bg-yellow-500/5 px-4 py-3 text-sm text-yellow-200">
            Google is rejecting the callback URL. Add this exact URI to your
            Google OAuth client&apos;s authorized redirect URIs:
            <code className="mt-2 block rounded bg-black/20 px-2 py-1 text-xs text-yellow-100">
              {redirectUri || 'loading redirect URI…'}
            </code>
          </div>
        ) : null}

        {status?.status === 'missing_credentials' ? (
          <div className="mt-5 rounded-xl border border-yellow-500/20 bg-yellow-500/5 px-4 py-3 text-sm text-yellow-300">
            Missing `YOUTUBE_CLIENT_ID` or `YOUTUBE_CLIENT_SECRET`. Add those
            first, then reload this page.
          </div>
        ) : null}

        <div className="mt-6 rounded-xl border border-surface-border bg-surface-elevated/40 p-4">
          <p className="text-[10px] font-medium uppercase tracking-widest text-text-muted">
            Channel
          </p>
          <Select value={selectedChannel} onValueChange={setSelectedChannel}>
            <SelectTrigger className="mt-2 w-full text-sm font-semibold text-text-primary">
              <SelectValue placeholder="Select channel" />
            </SelectTrigger>
            <SelectContent>
              {channelOptions.map((channel) => (
                <SelectItem key={channel} value={channel}>
                  {channel === VINCENT_CHANNEL_LABEL
                    ? '@vincentshipsit'
                    : channel}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="mt-4 rounded-xl border border-surface-border bg-surface-elevated/40 p-4">
          <p className="text-[10px] font-medium uppercase tracking-widest text-text-muted">
            Redirect URI
          </p>
          <p className="mt-2 break-all text-sm text-text-primary">
            {redirectUri || 'Loading…'}
          </p>
        </div>

        <div className="mt-6 flex items-center gap-3">
          <Button
            type="button"
            onClick={() => {
              setStarting(true);
              window.location.href = `/api/auth/youtube/start?channel=${encodeURIComponent(channelToReconnect)}&next=${encodeURIComponent(next)}`;
            }}
            variant="accent"
            size="lg"
          >
            {starting
              ? 'Opening Google OAuth…'
              : personal
                ? 'Connect YouTube'
                : 'Reconnect YouTube'}
          </Button>
          <span className="text-xs text-text-muted">
            You&apos;ll come back here automatically after consent.
          </span>
        </div>
      </div>
    </main>
  );
}
