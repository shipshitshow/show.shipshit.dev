import type { CommentReplyDraftCapability } from '@shipshitshow/types';
import { type NextRequest, NextResponse } from 'next/server';
import { getCommentDraftCapability } from '@/lib/comment-reply-drafts';
import { requireProducer } from '@/lib/producer-auth';
import { draftResponse } from '@/lib/youtube/comment-draft-response';

export async function GET() {
  const access = await requireProducer();
  if (!access.ok) return access.response;
  return NextResponse.json<CommentReplyDraftCapability>(
    getCommentDraftCapability(),
  );
}

export async function POST(req: NextRequest) {
  const access = await requireProducer();
  if (!access.ok) return access.response;
  return draftResponse(req, 'show');
}
