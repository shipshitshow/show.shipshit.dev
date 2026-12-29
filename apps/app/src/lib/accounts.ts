/**
 * The two YouTube accounts behind the one login. `show` is the default
 * everywhere: code that wants Vincent's personal channel has to ask for it, so
 * its data can never slip into a show report, sync or page.
 */
export type AccountId = 'show' | 'vincent';

/** Channel label of the personal channel: its token key and upload-plan name. */
export const VINCENT_CHANNEL_LABEL = 'vincent';

export const ACCOUNTS: ReadonlyArray<{
  home: string;
  id: AccountId;
  label: string;
}> = [
  { home: '/content', id: 'show', label: 'Ship Sh*t Show' },
  { home: '/vincent/analytics', id: 'vincent', label: 'Vincent Ships It' },
];

/** Which account a channel label belongs to. */
export function accountForChannel(label: string): AccountId {
  return label === VINCENT_CHANNEL_LABEL ? 'vincent' : 'show';
}

function isUnder(pathname: string, root: string): boolean {
  return pathname === root || pathname.startsWith(`${root}/`);
}

/** Which account a page or API path belongs to. */
export function accountForPath(pathname: string): AccountId {
  return isUnder(pathname, '/vincent') || isUnder(pathname, '/api/vincent')
    ? 'vincent'
    : 'show';
}

/** The Google sign-in screen for Vincent's channel. */
export function vincentConnectPath(next: string): string {
  return `/auth/youtube?${new URLSearchParams({ channel: VINCENT_CHANNEL_LABEL, next })}`;
}
