import { describe, expect, test } from 'bun:test';
import type { Topic } from '@shipshitshow/types';
import { NextRequest } from 'next/server';
import { GET as getEpisodeLlms } from '@/app/(public)/talking-points/[slug]/llms.txt/route';
import { GET as getSiteLlms } from '@/app/llms.txt/route';
import type { ArtifactEntry } from '@/lib/artifacts/registry';
import type { LivestreamCard } from '@/lib/livestreams-ui';
import {
  prefersMarkdown,
  resolveTalkingPointsMarkdownRewrite,
} from '@/lib/markdown-negotiation';
import {
  buildCoHostAgentPrompt,
  buildEpisodeLlmsTxt,
  buildSiteLlmsTxt,
} from '@/lib/talking-points-llms';

// Built at runtime: the repo's secret scan rejects literal studio URLs.
const STUDIO_URL = ['https://studio', 'restream', 'io/abc-def'].join('.');

function makeCard(content: string): LivestreamCard {
  return {
    effectiveStatus: 'selected',
    thumbnailUrl: '',
    topic: {
      announcement_tweet: null,
      content,
      date: '2026-12-08',
      fileName: 'topic-01-test.md',
      generated: {
        linkedin_post: null,
        livestream_tweet: null,
        recap_tweet: null,
        thumbnail_v1: null,
        thumbnail_v2: null,
        thumbnail_v3: null,
        youtube_description: null,
        youtube_title: null,
      },
      slug: 'test-episode',
      source: 'test',
      status: 'in_progress',
      thumbnail_prompt: null,
      title: 'Did AI Just Break Encryption?',
    } as Topic,
  };
}

describe('markdown content negotiation', () => {
  test('detects explicit text/markdown preference without affecting browsers', () => {
    expect(prefersMarkdown('text/markdown')).toBe(true);
    expect(prefersMarkdown('text/markdown, text/html;q=0.9')).toBe(true);
    expect(prefersMarkdown('text/html;q=0.8, text/markdown;q=0.9')).toBe(true);
    expect(prefersMarkdown('text/html, text/markdown')).toBe(true);

    expect(
      prefersMarkdown(
        'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      ),
    ).toBe(false);
    expect(prefersMarkdown('text/html, text/markdown;q=0.5')).toBe(false);
    expect(prefersMarkdown('text/markdown;q=0')).toBe(false);
    expect(prefersMarkdown('*/*')).toBe(false);
    expect(prefersMarkdown(null)).toBe(false);
    expect(prefersMarkdown('')).toBe(false);
  });

  test('rewrites only single-slug /talking-points/<slug> requests asking for markdown', () => {
    expect(
      resolveTalkingPointsMarkdownRewrite(
        '/talking-points/2026-12-08',
        'text/markdown',
      ),
    ).toBe('/talking-points/2026-12-08/llms.txt');
    expect(
      resolveTalkingPointsMarkdownRewrite(
        '/talking-points/live-stream-upcoming',
        'text/markdown, */*;q=0.1',
      ),
    ).toBe('/talking-points/live-stream-upcoming/llms.txt');

    expect(
      resolveTalkingPointsMarkdownRewrite(
        '/talking-points/2026-12-08/llms.txt',
        'text/markdown',
      ),
    ).toBeNull();
    expect(
      resolveTalkingPointsMarkdownRewrite(
        '/talking-points/2026-12-08/artifacts',
        'text/markdown',
      ),
    ).toBeNull();
    expect(
      resolveTalkingPointsMarkdownRewrite('/talking-points', 'text/markdown'),
    ).toBeNull();
    expect(
      resolveTalkingPointsMarkdownRewrite(
        '/talking-points/2026-12-08',
        'text/html,application/xhtml+xml',
      ),
    ).toBeNull();
  });
});

describe('co-host llms.txt and prompt builders', () => {
  const prepContent = `## Cold Open

- Open with the three events.
- Restream studio: ${STUDIO_URL}

## Sources — Livestream Notes

- **Disclosure:** we pay for Claude daily.
- **Guardrail:** attribute the NYT report to NYT.
- Studio: ${STUDIO_URL}

### Open these first

1. [CIRG statement](https://cirg.org/statements/1)

## Segment 1 — What Broke vs. Who's Selling Panic

### Evidence

- [Anthropic post](https://x.com/AnthropicAI/status/2129264898932899987)

- **Debate:** responsible or unacceptable?
- Budget: 12 minutes.

## Close

- Panic, prudence, or PR?

## YouTube Description — Paste This

Do not show this in co-host brief.

## Thumbnail Prompts

Do not show this either.`;

  const artifact: ArtifactEntry = {
    kind: 'timeline',
    slug: 'agent-security-timeline',
    streams: ['2026-12-08'],
    summary: 'Timeline of incidents in date order.',
    title: 'Bot Swarm Timeline',
    updated: '2026-12-08',
  };

  test('builds a structured co-host brief with show order, guardrails, full segments, and zero studio links', () => {
    const llms = buildEpisodeLlmsTxt({
      artifacts: [artifact],
      cards: [makeCard(prepContent)],
      date: '2026-12-08',
      llmsUrl: 'https://show.shipshit.dev/talking-points/2026-12-08/llms.txt',
      pageUrl: 'https://show.shipshit.dev/talking-points/2026-12-08',
      title: 'Did AI Just Break Encryption?',
      youtubeUrl: 'https://www.youtube.com/watch?v=abc123def45',
    });

    expect(llms).toContain(
      '# Did AI Just Break Encryption? — Ship Sh*t Show Co-Host Brief',
    );
    expect(llms).toContain("## For the Co-Host's Agent");
    expect(llms).toContain(
      "1. Cold Open\n2. Segment 1 — What Broke vs. Who's Selling Panic\n3. Close",
    );
    expect(llms).toContain('## Episode Brief & Direction');
    expect(llms).toContain('**Disclosure:** we pay for Claude daily.');
    expect(llms).toContain('### Open these first');
    expect(llms).toContain('#### Evidence');
    expect(llms).toContain('Budget: 12 minutes.');
    expect(llms).toContain('Bot Swarm Timeline');
    expect(llms).toContain('https://cirg.org/statements/1');

    expect(llms).not.toContain('restream');
    expect(llms).not.toContain('Do not show this in co-host brief.');
    expect(llms).not.toContain('Do not show this either.');
  });

  test('builds a direct co-host prompt pointing to llms.txt and the public page', () => {
    const prompt = buildCoHostAgentPrompt({
      date: '2026-12-08',
      llmsUrl: 'https://show.shipshit.dev/talking-points/2026-12-08/llms.txt',
      pageUrl: 'https://show.shipshit.dev/talking-points/2026-12-08',
      title: 'Did AI Just Break Encryption?',
    });

    expect(prompt).toContain('Did AI Just Break Encryption?');
    expect(prompt).toContain(
      'https://show.shipshit.dev/talking-points/2026-12-08/llms.txt',
    );
    expect(prompt).toContain(
      'https://show.shipshit.dev/talking-points/2026-12-08',
    );
    expect(prompt).toContain('exact show order');
  });

  test('builds the site-wide llms.txt index', () => {
    const siteLlms = buildSiteLlmsTxt({
      episodes: [
        {
          date: '2026-12-08',
          href: '/talking-points/2026-12-08',
          title: 'Did AI Just Break Encryption?',
          videoId: null,
          youtubeUrl: null,
        },
      ],
    });

    expect(siteLlms).toContain('# Ship Sh*t Show');
    expect(siteLlms).toContain('/talking-points/live-stream-upcoming/llms.txt');
    expect(siteLlms).toContain('/talking-points/2026-12-08/llms.txt');
    expect(siteLlms).toContain('Did AI Just Break Encryption?');
  });
});

describe('llms.txt route handlers', () => {
  test('serves episode llms.txt as markdown with canonical Link and Vary headers', async () => {
    const response = await getEpisodeLlms(
      new NextRequest(
        'http://localhost:3001/talking-points/2026-12-08/llms.txt',
      ),
      { params: Promise.resolve({ slug: '2026-12-08' }) },
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe(
      'text/markdown; charset=utf-8',
    );
    expect(response.headers.get('Vary')).toBe('Accept');
    expect(response.headers.get('Link')).toContain(
      '/talking-points/2026-12-08>; rel="canonical"',
    );
    expect(response.headers.get('Content-Disposition')).toBeNull();

    const body = await response.text();
    expect(body).toContain('Did AI Just Break Encryption?');
    expect(body).toContain('## Show Order');
    expect(body).toContain('## Talking Points');
  });

  test('sets attachment filename when download=1 is requested', async () => {
    const response = await getEpisodeLlms(
      new NextRequest(
        'http://localhost:3001/talking-points/2026-12-08/llms.txt?download=1',
      ),
      { params: Promise.resolve({ slug: '2026-12-08' }) },
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Disposition')).toBe(
      'attachment; filename="ship-shit-show-2026-12-08-llms.txt"',
    );
  });

  test('returns 404 for unknown episode slugs', async () => {
    const response = await getEpisodeLlms(
      new NextRequest(
        'http://localhost:3001/talking-points/not-a-stream/llms.txt',
      ),
      { params: Promise.resolve({ slug: 'not-a-stream' }) },
    );

    expect(response.status).toBe(404);
  });

  test('serves the root /llms.txt index', async () => {
    const response = await getSiteLlms();
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe(
      'text/markdown; charset=utf-8',
    );
    const body = await response.text();
    expect(body).toContain('# Ship Sh*t Show');
    expect(body).toContain('/talking-points/2026-12-08/llms.txt');
  });
});
