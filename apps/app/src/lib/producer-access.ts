export const PRODUCER_USER_IDS_ENV = 'PRODUCER_CLERK_USER_IDS';
/** Clerk user IDs that may open the personal account. Unset means nobody. */
export const VINCENT_USER_IDS_ENV = 'VINCENT_CLERK_USER_IDS';
export const SIGN_IN_PATH = '/sign-in';
export const PRODUCERS_ONLY_PATH = '/producers-only';
const PRODUCER_ACCESS_API_PATH = '/api/producer/access';

export type ProducerDenialReason =
  | 'signed_out'
  | 'not_producer'
  | 'not_account_owner';

export type ProducerAccess =
  | { ok: true; userId: string }
  | { ok: false; reason: ProducerDenialReason };

export interface ProducerDenial {
  status: 401 | 403;
  code: 'sign_in_required' | 'producer_required' | 'account_owner_required';
  error: string;
}

const EXACT_PUBLIC_PATHS = new Set([
  '/',
  PRODUCERS_ONLY_PATH,
  PRODUCER_ACCESS_API_PATH,
  '/llms.txt',
  '/robots.txt',
  '/sitemap.xml',
]);

const PUBLIC_PREFIXES = [
  '/artifacts',
  '/sign-in',
  '/sign-up',
  '/login',
  '/talking-points',
  '/api/cron',
  '/api/og',
  '/api/public',
  '/__clerk',
];

/** Comma-separated Clerk user IDs; blanks and non-`user_` entries are dropped. */
export function parseProducerUserIds(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((id) => id.trim())
    .filter((id) => id.startsWith('user_'));
}

export function evaluateProducerAccess(
  userId: string | null | undefined,
  raw: string | undefined = process.env[PRODUCER_USER_IDS_ENV],
): ProducerAccess {
  if (!userId) return { ok: false, reason: 'signed_out' };
  if (!parseProducerUserIds(raw).includes(userId)) {
    return { ok: false, reason: 'not_producer' };
  }
  return { ok: true, userId };
}

/**
 * The personal account: a producer who is also on its own list. Being a show
 * producer is never enough, and an empty list lets nobody in.
 */
export function evaluateVincentAccess(
  userId: string | null | undefined,
  producers: string | undefined = process.env[PRODUCER_USER_IDS_ENV],
  owners: string | undefined = process.env[VINCENT_USER_IDS_ENV],
): ProducerAccess {
  const access = evaluateProducerAccess(userId, producers);
  if (!access.ok) return access;
  return parseProducerUserIds(owners).includes(access.userId)
    ? access
    : { ok: false, reason: 'not_account_owner' };
}

/** Where a page request goes after a denial. */
export function denialPath(reason: ProducerDenialReason): string {
  if (reason === 'signed_out') return SIGN_IN_PATH;
  return reason === 'not_account_owner' ? '/analytics' : PRODUCERS_ONLY_PATH;
}

export function classifyPath(pathname: string): 'public' | 'producer' {
  if (EXACT_PUBLIC_PATHS.has(pathname)) return 'public';
  const isPublicPrefix = PUBLIC_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
  return isPublicPrefix ? 'public' : 'producer';
}

export function producerDenial(reason: ProducerDenialReason): ProducerDenial {
  if (reason === 'signed_out') {
    return {
      code: 'sign_in_required',
      error: 'Sign in to continue.',
      status: 401,
    };
  }
  if (reason === 'not_account_owner') {
    return {
      code: 'account_owner_required',
      error: 'Only the owner of this account can use this.',
      status: 403,
    };
  }
  return {
    code: 'producer_required',
    error: 'Only producers can use this.',
    status: 403,
  };
}
