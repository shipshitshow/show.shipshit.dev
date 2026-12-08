import { type NextRequest, NextResponse } from 'next/server';
import {
  readEpisodeProduction,
  updateEpisodeProduction,
} from '@/lib/episode-production-store';
import { resolveStreamDate } from '@/lib/livestreams-routing';
import { requireProducer } from '@/lib/producer-auth';
import { isStorageWritable } from '@/lib/storage-capability-server';

const headers = { 'Cache-Control': 'private, no-store' };

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const producer = await requireProducer();
  if (!producer.ok) return producer.response;

  const { slug } = await params;
  const date = await resolveStreamDate(slug);
  if (!date) {
    return NextResponse.json(
      { error: 'Episode not found.' },
      { headers, status: 404 },
    );
  }

  const state = await readEpisodeProduction(date);
  return NextResponse.json(
    { isWritable: isStorageWritable(), state },
    { headers },
  );
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const producer = await requireProducer();
  if (!producer.ok) return producer.response;

  const { slug } = await params;
  const date = await resolveStreamDate(slug);
  if (!date) {
    return NextResponse.json(
      { error: 'Episode not found.' },
      { headers, status: 404 },
    );
  }

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const state = await updateEpisodeProduction(date, {
      gates: body.gates as never,
      markers: body.markers as never,
      preflight: body.preflight as never,
    });
    return NextResponse.json(
      { isWritable: isStorageWritable(), state },
      { headers },
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'Could not save episode production state.';
    return NextResponse.json(
      { error: message },
      { headers, status: message.includes('Upstash Redis') ? 503 : 400 },
    );
  }
}
