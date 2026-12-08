import { listEpisodePages } from '@/lib/episode-pages';
import { buildSiteLlmsTxt } from '@/lib/talking-points-llms';

export const revalidate = 3600;

export async function GET() {
  const episodes = await listEpisodePages();
  const body = buildSiteLlmsTxt({ episodes });

  return new Response(body, {
    headers: {
      'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
      'Content-Type': 'text/markdown; charset=utf-8',
    },
    status: 200,
  });
}
