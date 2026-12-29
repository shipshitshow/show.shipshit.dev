import type { NextRequest } from 'next/server';
import { requireVincent } from '@/lib/producer-auth';
import { reportResponse } from '@/lib/youtube/report';

export async function GET(req: NextRequest) {
  const access = await requireVincent();
  if (!access.ok) return access.response;
  return reportResponse(req, 'vincent');
}
