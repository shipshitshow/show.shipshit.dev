import type { NextRequest } from 'next/server';
import { requireVincent } from '@/lib/producer-auth';
import { commentsResponse } from '@/lib/youtube/comment-responses';

export async function GET(req: NextRequest) {
  const access = await requireVincent();
  if (!access.ok) return access.response;
  return commentsResponse(req, 'vincent');
}
