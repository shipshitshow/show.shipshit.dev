import type { NextRequest } from 'next/server';
import { requireProducer } from '@/lib/producer-auth';
import { commentsResponse } from '@/lib/youtube/comment-responses';

export async function GET(req: NextRequest) {
  const access = await requireProducer();
  if (!access.ok) return access.response;
  return commentsResponse(req, 'show');
}
