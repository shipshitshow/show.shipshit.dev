/** Where a clip goes: X through Genfeed, then the link to the live chat. */
import { callGenfeedTool } from '@/lib/genfeed/client';

export interface ShowAccount {
  brandId: string;
  credentialId: string;
  /** Only when the Genfeed key reaches more than one organization. */
  organization?: string;
}

type Json = Record<string, unknown>;
export type CallTool = (name: string, args: Json) => Promise<unknown>;

const PUBLISH_WAIT_MS = 60_000;
const POLL_MS = 3_000;
const X_POST = /^https:\/\/(?:www\.)?(?:x|twitter)\.com\/[^/]+\/status\/\d+/;

const callGenfeed: CallTool = (name, args) => callGenfeedTool(name, args);

/** Genfeed wraps some results in `data`. */
function unwrap(result: unknown): Json {
  const value = (result ?? {}) as Json;
  return (value.data ?? value) as Json;
}

/** Puts the file in the private Genfeed Library. Nothing is public yet. */
export async function uploadClip(
  account: ShowAccount,
  file: string,
  filename: string,
  call: CallTool = callGenfeed,
): Promise<string> {
  const scope = {
    brandId: account.brandId,
    ...(account.organization && { organization: account.organization }),
  };
  const ticket = unwrap(
    await call('request_media_upload', {
      ...scope,
      category: 'video',
      contentType: 'video/mp4',
      filename,
    }),
  );
  const { assetId, uploadUrl } = ticket;
  if (typeof assetId !== 'string' || typeof uploadUrl !== 'string')
    throw new Error('Genfeed did not return an upload address.');
  const sent = await fetch(uploadUrl, {
    body: Bun.file(file),
    headers: (ticket.headers as Record<string, string> | undefined) ?? {
      'Content-Type': 'video/mp4',
    },
    method: 'PUT',
    signal: AbortSignal.timeout(120_000),
  });
  if (!sent.ok) throw new Error(`The video upload failed (${sent.status}).`);
  await call('complete_media_upload', { ...scope, assetId });
  return assetId;
}

/** A draft on Genfeed. `key` makes a retry return the same draft. */
export async function createDraft(
  account: ShowAccount,
  input: { assetId: string; key: string; text: string },
  call: CallTool = callGenfeed,
): Promise<string> {
  const release = unwrap(
    await call('create_scheduled_release', {
      ...(account.organization && { organization: account.organization }),
      idempotencyKey: input.key,
      release: {
        baseContent: input.text,
        brandId: account.brandId,
        media: [{ assetId: input.assetId, kind: 'video' }],
        status: 'draft',
        targets: [{ credentialId: account.credentialId, platform: 'twitter' }],
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        title: input.text.slice(0, 80),
      },
    }),
  );
  if (typeof release.id !== 'string')
    throw new Error('Genfeed did not return the draft.');
  return release.id;
}

/**
 * Makes the draft public. Call it only for the host's own POST press: that
 * press, on this clip and this text, is the confirmation Genfeed asks for.
 */
export async function publishDraft(
  account: ShowAccount,
  releaseId: string,
  call: CallTool = callGenfeed,
): Promise<void> {
  await call('control_scheduled_release', {
    ...(account.organization && { organization: account.organization }),
    action: 'publish-now',
    confirmed: true,
    releaseId,
  });
}

export function readRelease(release: Json): { failed: boolean; url?: string } {
  const targets = Array.isArray(release.targets)
    ? (release.targets as Json[])
    : [];
  return {
    failed: /fail/i.test(String(release.status)),
    url: targets
      .map((target) => target.url)
      .find(
        (url): url is string => typeof url === 'string' && X_POST.test(url),
      ),
  };
}

/** The public post's address, or null when X has not returned it in time. */
export async function waitForPost(
  account: ShowAccount,
  releaseId: string,
  call: CallTool = callGenfeed,
  waitMs = PUBLISH_WAIT_MS,
): Promise<string | null> {
  const deadline = Date.now() + waitMs;
  while (Date.now() < deadline) {
    const release = await call('get_scheduled_release', {
      ...(account.organization && { organization: account.organization }),
      releaseId,
    }).catch(() => null);
    const { failed, url } = readRelease(unwrap(release));
    if (url) return url;
    if (failed) throw new Error('X refused the post. Open Genfeed for why.');
    await Bun.sleep(POLL_MS);
  }
  return null;
}

/** Needs "Enable remote API control of extension" on in Social Stream. */
export async function sendToChat(session: string, text: string): Promise<void> {
  const response = await fetch(
    `https://io.socialstream.ninja/${encodeURIComponent(session)}`,
    {
      body: JSON.stringify({ action: 'sendChat', apiid: session, value: text }),
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
      signal: AbortSignal.timeout(15_000),
    },
  );
  const answer = await response.text();
  if (!response.ok || /failed|timeout/i.test(answer))
    throw new Error('The live chat did not take the link.');
}
