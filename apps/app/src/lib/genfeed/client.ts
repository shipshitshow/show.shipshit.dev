/**
 * Genfeed hosted MCP client for show.shipshit.dev.
 *
 * Follows the Genfeed skill rules strictly:
 * - Auth via `Authorization: Bearer <GENFEED_API_KEY>`, never in the URL.
 * - Never guesses `brandId` or `credentialId`: reads them via `get_brands`
 *   and `list_brand_publishing_readiness`.
 * - Drafts use `create_post` with `confirmed` NEVER set.
 * - Scheduled releases validate target capabilities first, pass an
 *   `idempotencyKey`, default `aiGenerated: false` for real show footage,
 *   and NEVER auto-resolve pending approvals.
 */

const DEFAULT_GENFEED_MCP_URL =
  'https://mcp.genfeed.ai/mcp?toolsets=core,scheduler,content,generation,analytics,brand,knowledge,onboarding';

export interface GenfeedBrandChannel {
  credentialId: string;
  handle?: string;
  platform: string;
  ready: boolean;
}

export interface GenfeedBrandSummary {
  channels: GenfeedBrandChannel[];
  id: string;
  name: string;
}

export interface GenfeedStatus {
  brands: GenfeedBrandSummary[];
  configured: boolean;
  credits?: number | null;
  error?: string;
}

export interface GenfeedStageResult {
  approvalId?: string;
  id?: string;
  mode: 'draft' | 'scheduled_release';
  pendingApproval: boolean;
  platform: string;
  raw?: unknown;
  title: string;
}

export function getGenfeedConfig(): {
  apiKey: string;
  url: string;
} | null {
  const apiKey = process.env.GENFEED_API_KEY?.trim();
  if (!apiKey) return null;
  const url = process.env.GENFEED_MCP_URL?.trim() || DEFAULT_GENFEED_MCP_URL;
  return { apiKey, url };
}

export function isGenfeedConfigured(): boolean {
  return getGenfeedConfig() !== null;
}

interface McpToolResponse {
  error?: { code?: number; message?: string };
  result?: {
    content?: Array<{ text?: string; type?: string }>;
    isError?: boolean;
    structuredContent?: unknown;
  };
}

function parseToolPayload(payload: McpToolResponse): unknown {
  if (payload.error) {
    throw new Error(payload.error.message || 'Genfeed MCP error');
  }
  const result = payload.result;
  if (!result) return null;
  if (result.isError) {
    const msg =
      result.content
        ?.map((c) => c.text)
        .filter(Boolean)
        .join(' ') || 'Genfeed tool call failed';
    throw new Error(msg);
  }
  if (result.structuredContent !== undefined) return result.structuredContent;
  const text = result.content?.find((c) => typeof c.text === 'string')?.text;
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export async function callGenfeedTool<T = unknown>(
  name: string,
  args: Record<string, unknown> = {},
  fetchImpl: typeof fetch = fetch,
): Promise<T> {
  const config = getGenfeedConfig();
  if (!config) {
    throw new Error('GENFEED_API_KEY is not configured.');
  }

  const res = await fetchImpl(config.url, {
    body: JSON.stringify({
      id: `sss-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      jsonrpc: '2.0',
      method: 'tools/call',
      params: { arguments: args, name },
    }),
    headers: {
      Accept: 'application/json, text/event-stream',
      Authorization: `Bearer ${config.apiKey}`,
      'Content-Type': 'application/json',
    },
    method: 'POST',
    signal: AbortSignal.timeout(20_000),
  });

  if (res.status === 401 || res.status === 403) {
    throw new Error(
      'Genfeed rejected the API key. Regenerate with `genfeed keys create -n "show" -p mcp`.',
    );
  }
  if (!res.ok) {
    throw new Error(`Genfeed MCP returned HTTP ${res.status}`);
  }

  const contentType = res.headers.get('content-type') ?? '';
  if (contentType.includes('text/event-stream')) {
    const raw = await res.text();
    const dataLines = raw
      .split('\n')
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trim())
      .filter(Boolean);
    const last = dataLines.at(-1);
    if (!last) throw new Error('Genfeed MCP returned an empty event stream.');
    return parseToolPayload(JSON.parse(last) as McpToolResponse) as T;
  }

  return parseToolPayload((await res.json()) as McpToolResponse) as T;
}

function asArray(value: unknown): Record<string, unknown>[] {
  if (Array.isArray(value)) {
    return value.filter(
      (item): item is Record<string, unknown> =>
        Boolean(item) && typeof item === 'object',
    );
  }
  if (value && typeof value === 'object') {
    for (const key of ['brands', 'items', 'channels', 'targets', 'data']) {
      const nested = (value as Record<string, unknown>)[key];
      if (Array.isArray(nested)) return asArray(nested);
    }
  }
  return [];
}

export async function getGenfeedStatus(
  fetchImpl: typeof fetch = fetch,
): Promise<GenfeedStatus> {
  if (!isGenfeedConfigured()) {
    return { brands: [], configured: false };
  }

  try {
    const [account, brandsRaw] = await Promise.all([
      callGenfeedTool<Record<string, unknown>>(
        'get_account',
        { include: ['credits'] },
        fetchImpl,
      ).catch(() => null),
      callGenfeedTool<unknown>('get_brands', {}, fetchImpl),
    ]);

    const rawBrands = asArray(brandsRaw);
    const brands: GenfeedBrandSummary[] = await Promise.all(
      rawBrands.slice(0, 10).map(async (brand) => {
        const id = String(brand.id ?? brand._id ?? '');
        const name = String(brand.name ?? brand.title ?? id);
        let channels: GenfeedBrandChannel[] = [];
        if (id) {
          const readiness = await callGenfeedTool<unknown>(
            'list_brand_publishing_readiness',
            { brandId: id },
            fetchImpl,
          ).catch(() => null);
          channels = asArray(readiness)
            .map((ch) => ({
              credentialId: String(
                ch.credentialId ?? ch.credential_id ?? ch.id ?? '',
              ),
              handle:
                typeof ch.handle === 'string'
                  ? ch.handle
                  : typeof ch.username === 'string'
                    ? ch.username
                    : undefined,
              platform: String(ch.platform ?? 'unknown').toLowerCase(),
              ready:
                ch.ready === true ||
                ch.status === 'ready' ||
                ch.status === 'connected' ||
                ch.healthy === true,
            }))
            .filter((ch) => ch.credentialId.length > 0);
        }
        return { channels, id, name };
      }),
    );

    const credits =
      typeof account?.credits === 'number'
        ? account.credits
        : typeof (account?.credits as Record<string, unknown> | undefined)
              ?.balance === 'number'
          ? Number((account?.credits as Record<string, unknown>).balance)
          : null;

    return { brands, configured: true, credits };
  } catch (error) {
    return {
      brands: [],
      configured: true,
      error: error instanceof Error ? error.message : 'Genfeed check failed.',
    };
  }
}

export async function createGenfeedDraft(
  {
    brandId,
    content,
    mediaUrl,
    platform,
    title,
  }: {
    brandId: string;
    content: string;
    mediaUrl?: string;
    platform: string;
    title: string;
  },
  fetchImpl: typeof fetch = fetch,
): Promise<GenfeedStageResult> {
  // Hard rule: never pass `confirmed` on `create_post` — drafts only.
  const payload = await callGenfeedTool<Record<string, unknown>>(
    'create_post',
    {
      aiGenerated: false,
      brandId,
      content,
      ...(mediaUrl ? { mediaUrls: [mediaUrl] } : {}),
      platform,
      title,
    },
    fetchImpl,
  );

  return {
    id:
      typeof payload?.id === 'string'
        ? payload.id
        : typeof payload?.postId === 'string'
          ? payload.postId
          : undefined,
    mode: 'draft',
    pendingApproval: false,
    platform,
    raw: payload,
    title,
  };
}

export async function createGenfeedScheduledRelease(
  {
    baseContent,
    brandId,
    credentialId,
    idempotencyKey,
    mediaUrl,
    platform,
    scheduledAt,
    timezone = 'Europe/Paris',
    title,
  }: {
    baseContent: string;
    brandId: string;
    credentialId: string;
    idempotencyKey: string;
    mediaUrl?: string;
    platform: string;
    scheduledAt?: string;
    timezone?: string;
    title: string;
  },
  fetchImpl: typeof fetch = fetch,
): Promise<GenfeedStageResult> {
  // Follow Genfeed scheduler contract: capabilities -> validate -> create_scheduled_release
  await callGenfeedTool(
    'get_scheduler_capabilities',
    { platform },
    fetchImpl,
  ).catch(() => null);

  const target = {
    aiGenerated: false,
    credentialId,
    ...(mediaUrl ? { mediaUrls: [mediaUrl] } : {}),
    platform,
    ...(scheduledAt ? { scheduledAt } : {}),
  };

  const validation = await callGenfeedTool<Record<string, unknown>>(
    'validate_scheduler_target',
    { brandId, target },
    fetchImpl,
  ).catch(() => null);

  if (
    validation &&
    Array.isArray(validation.errors) &&
    validation.errors.length > 0
  ) {
    throw new Error(
      `Target validation failed: ${validation.errors.map(String).join('; ')}`,
    );
  }

  const response = await callGenfeedTool<Record<string, unknown>>(
    'create_scheduled_release',
    {
      brandId,
      idempotencyKey,
      release: {
        baseContent,
        targets: [target],
        timezone,
        title,
      },
    },
    fetchImpl,
  );

  const approvalId =
    typeof response?.approvalId === 'string'
      ? response.approvalId
      : typeof response?.approval_id === 'string'
        ? response.approval_id
        : undefined;
  const releaseId =
    typeof response?.releaseId === 'string'
      ? response.releaseId
      : typeof response?.id === 'string'
        ? response.id
        : undefined;

  return {
    approvalId,
    id: releaseId,
    mode: 'scheduled_release',
    pendingApproval:
      Boolean(approvalId) || response?.status === 'pending_approval',
    platform,
    raw: response,
    title,
  };
}
