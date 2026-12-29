import type { NextRequest } from 'next/server';
import { requireVincent } from '@/lib/producer-auth';
import { replyResponse } from '@/lib/youtube/comment-responses';

export async function POST(req: NextRequest) {
  const access = await requireVincent();
  if (!access.ok) return access.response;
  return replyResponse(req, 'vincent');
}
