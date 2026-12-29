import type { NextRequest } from 'next/server';
import { requireProducer } from '@/lib/producer-auth';
import { reportResponse } from '@/lib/youtube/report';

export async function GET(req: NextRequest) {
  const access = await requireProducer();
  if (!access.ok) return access.response;
  return reportResponse(req, 'show');
}
