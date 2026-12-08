import { type NextRequest, NextResponse } from 'next/server';
import { requireProducer } from '@/lib/producer-auth';
import { loadTrendRadar } from '@/lib/trend-radar';

export async function GET(req: NextRequest) {
  const producer = await requireProducer();
  if (!producer.ok) return producer.response;

  const force = req.nextUrl.searchParams.get('refresh') === '1';
  const response = await loadTrendRadar({ force });

  return NextResponse.json(response, {
    headers: { 'Cache-Control': 'private, max-age=120' },
  });
}
