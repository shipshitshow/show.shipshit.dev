import { type NextRequest, NextResponse } from 'next/server';
import {
  addSubscriber,
  normalizeSubscriberEmail,
} from '@/lib/subscribers-store';

const headers = { 'Cache-Control': 'no-store' };

/**
 * Public weekly show-notes signup (`/api/public/subscribe`).
 * Captures UTM source/campaign from X/LinkedIn/YouTube traffic into the
 * show's owned subscriber list. Includes a hidden honeypot field.
 */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as {
    company?: string;
    email?: string;
    sourcePath?: string;
    utmCampaign?: string | null;
    utmSource?: string | null;
  } | null;

  // Silent honeypot drop for bots.
  if (body?.company && body.company.trim().length > 0) {
    return NextResponse.json({ ok: true }, { headers });
  }

  const email = body?.email ? normalizeSubscriberEmail(body.email) : null;
  if (!email) {
    return NextResponse.json(
      { error: 'Enter a valid email address.' },
      { headers, status: 400 },
    );
  }

  try {
    await addSubscriber({
      email,
      sourcePath:
        typeof body?.sourcePath === 'string' && body.sourcePath.startsWith('/')
          ? body.sourcePath
          : '/',
      utmCampaign:
        typeof body?.utmCampaign === 'string' ? body.utmCampaign : null,
      utmSource: typeof body?.utmSource === 'string' ? body.utmSource : null,
    });
    return NextResponse.json({ ok: true }, { headers, status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Could not save subscription.';
    return NextResponse.json(
      { error: message },
      { headers, status: message.includes('Upstash Redis') ? 503 : 500 },
    );
  }
}
