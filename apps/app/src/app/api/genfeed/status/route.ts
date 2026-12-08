import { NextResponse } from 'next/server';
import { getGenfeedStatus } from '@/lib/genfeed/client';
import { requireProducer } from '@/lib/producer-auth';

export async function GET() {
  const producer = await requireProducer();
  if (!producer.ok) return producer.response;

  const status = await getGenfeedStatus();
  return NextResponse.json(status, {
    headers: { 'Cache-Control': 'private, max-age=60' },
  });
}
