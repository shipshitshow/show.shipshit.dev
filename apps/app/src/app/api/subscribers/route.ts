import { NextResponse } from 'next/server';
import { requireProducer } from '@/lib/producer-auth';
import { listSubscribers } from '@/lib/subscribers-store';

export async function GET() {
  const producer = await requireProducer();
  if (!producer.ok) return producer.response;

  const subscribers = await listSubscribers();
  return NextResponse.json(
    { count: subscribers.length, subscribers },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
}
