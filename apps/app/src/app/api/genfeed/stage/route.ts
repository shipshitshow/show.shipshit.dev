import { type NextRequest, NextResponse } from 'next/server';
import {
  createGenfeedDraft,
  createGenfeedScheduledRelease,
  isGenfeedConfigured,
} from '@/lib/genfeed/client';
import { requireProducer } from '@/lib/producer-auth';

const headers = { 'Cache-Control': 'private, no-store' };

/**
 * Stages one post in Genfeed as a draft (`create_post`, confirmed NEVER set)
 * or an approval-gated scheduled release (`create_scheduled_release`).
 * Never auto-publishes or resolves Genfeed approvals.
 */
export async function POST(req: NextRequest) {
  const producer = await requireProducer();
  if (!producer.ok) return producer.response;

  if (!isGenfeedConfigured()) {
    return NextResponse.json(
      {
        error:
          'GENFEED_API_KEY is not configured. Create one with `genfeed login && genfeed keys create -n "show" -p mcp`.',
      },
      { headers, status: 503 },
    );
  }

  const body = (await req.json().catch(() => null)) as {
    brandId?: string;
    content?: string;
    credentialId?: string;
    idempotencyKey?: string;
    mediaUrl?: string;
    mode?: 'draft' | 'scheduled_release';
    platform?: string;
    scheduledAt?: string;
    title?: string;
  } | null;

  const brandId = body?.brandId?.trim();
  const content = body?.content?.trim();
  const platform = body?.platform?.trim().toLowerCase();
  const title = body?.title?.trim();
  const mode =
    body?.mode === 'scheduled_release' ? 'scheduled_release' : 'draft';

  if (!brandId || !content || !platform || !title) {
    return NextResponse.json(
      { error: 'brandId, platform, title, and content are required.' },
      { headers, status: 400 },
    );
  }

  try {
    if (mode === 'scheduled_release') {
      const credentialId = body?.credentialId?.trim();
      const idempotencyKey =
        body?.idempotencyKey?.trim() || `sss:${Date.now()}:${platform}`;
      if (!credentialId) {
        return NextResponse.json(
          { error: 'credentialId is required for a scheduled release.' },
          { headers, status: 400 },
        );
      }
      const result = await createGenfeedScheduledRelease({
        baseContent: content,
        brandId,
        credentialId,
        idempotencyKey,
        mediaUrl: body?.mediaUrl?.trim() || undefined,
        platform,
        scheduledAt: body?.scheduledAt?.trim() || undefined,
        title,
      });
      return NextResponse.json(result, { headers });
    }

    const result = await createGenfeedDraft({
      brandId,
      content,
      mediaUrl: body?.mediaUrl?.trim() || undefined,
      platform,
      title,
    });
    return NextResponse.json(result, { headers });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : 'Genfeed staging failed.',
      },
      { headers, status: 502 },
    );
  }
}
