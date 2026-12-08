import { buildTrendsSearchResponse } from '@shipshitshow/talking-points';
import { type NextRequest, NextResponse } from 'next/server';
import { requireProducer } from '@/lib/producer-auth';
import {
  searchAppGitHub,
  searchAppHN,
  searchAppReddit,
  searchAppX,
  searchAppYouTube,
} from '@/lib/talking-points-sources';

export async function GET(req: NextRequest) {
  const producer = await requireProducer();
  if (!producer.ok) return producer.response;

  const query = req.nextUrl.searchParams.get('q');
  if (!query) {
    return NextResponse.json({ error: 'Missing q parameter' }, { status: 400 });
  }

  const source = req.nextUrl.searchParams.get('source');
  const searchers =
    source === 'x'
      ? [() => searchAppX(query)]
      : source === 'github'
        ? [() => searchAppGitHub(query)]
        : source === 'hackernews'
          ? [() => searchAppHN(query)]
          : source === 'reddit'
            ? [() => searchAppReddit(query)]
            : source === 'youtube'
              ? [() => searchAppYouTube(query)]
              : [
                  () => searchAppHN(query),
                  () => searchAppReddit(query),
                  () => searchAppGitHub(query),
                  () => searchAppYouTube(query),
                  () => searchAppX(query),
                ];

  const response = await buildTrendsSearchResponse(query, searchers);

  return NextResponse.json(response);
}
