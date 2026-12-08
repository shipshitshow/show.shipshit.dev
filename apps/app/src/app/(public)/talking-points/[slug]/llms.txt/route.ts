import type { NextRequest } from 'next/server';
import { loadPublicEpisodeBrief } from '@/lib/talking-points-llms';

export const revalidate = 60;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const loaded = await loadPublicEpisodeBrief(slug);

  if (!loaded) {
    return new Response('Talking points not found.\n', {
      headers: {
        'Cache-Control': 'no-store',
        'Content-Type': 'text/plain; charset=utf-8',
      },
      status: 404,
    });
  }

  const { brief, resolvedDate } = loaded;
  const headers = new Headers({
    'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
    'Content-Type': 'text/markdown; charset=utf-8',
    Link: `<${brief.pageUrl}>; rel="canonical"`,
    Vary: 'Accept',
  });

  if (request.nextUrl.searchParams.get('download') === '1') {
    headers.set(
      'Content-Disposition',
      `attachment; filename="ship-shit-show-${resolvedDate}-llms.txt"`,
    );
  }

  return new Response(brief.llmsText, { headers, status: 200 });
}
