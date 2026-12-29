import type { NextRequest } from 'next/server';
import { requireProducer } from '@/lib/producer-auth';
import { replyResponse } from '@/lib/youtube/comment-responses';

export async function POST(req: NextRequest) {
  const access = await requireProducer();
  if (!access.ok) return access.response;
  return replyResponse(req, 'show');
}
