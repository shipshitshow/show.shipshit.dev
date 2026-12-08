import { describe, expect, test } from 'bun:test';
import type { TrendItem } from '@shipshitshow/types';
import {
  annotateTrendCoverage,
  annotateTrendVelocity,
  clusterTrendItems,
} from './cluster';
import { buildTrendsResponse, SourceUnconfiguredError } from './feed';
import { sortTrendItemsBy } from './ranking';
import { parseYouTubeAtomFeed } from './watchlist';

function makeItem(
  overrides: Partial<TrendItem> & { id: string; title: string },
): TrendItem {
  return {
    commentCount: 20,
    score: 120,
    source: 'hackernews',
    timestamp: new Date(Date.now() - 2 * 3_600_000).toISOString(),
    url: `https://example.com/${overrides.id}`,
    ...overrides,
  };
}

describe('clusterTrendItems', () => {
  test('clusters overlapping stories across distinct sources', () => {
    const hn = makeItem({
      id: 'hn-1',
      source: 'hackernews',
      title: 'Replacing Salesforce CRM with Claude Code agents in one weekend',
    });
    const reddit = makeItem({
      id: 'rd-1',
      source: 'reddit',
      title:
        'We replaced Salesforce CRM using Claude Code agents over a weekend',
    });
    const unrelated = makeItem({
      id: 'gh-1',
      source: 'github',
      title: 'Fast Rust SQLite replication proxy',
    });

    const clustered = clusterTrendItems([hn, reddit, unrelated]);
    expect(clustered[0].clusterSize).toBe(2);
    expect(clustered[0].clusterSources).toEqual(['hackernews', 'reddit']);
    expect(clustered[1].clusterId).toBe(clustered[0].clusterId);
    expect(clustered[2].clusterSize).toBeUndefined();
  });
});

describe('annotateTrendVelocity', () => {
  test('uses snapshot delta when previous score is available', () => {
    const now = Date.parse('2026-12-08T12:00:00Z');
    const item = makeItem({ id: 'hn-1', score: 260, title: 'MCP Server' });
    const [annotated] = annotateTrendVelocity(
      [item],
      {
        fetchedAt: '2026-12-08T10:00:00Z',
        scores: { 'hn-1': 100 },
      },
      now,
    );
    expect(annotated.velocityPerHour).toBe(80);
  });
});

describe('annotateTrendCoverage', () => {
  test('flags trends overlapping a past episode title', () => {
    const item = makeItem({
      id: 'hn-2',
      title: 'Did AI Just Break Modern Encryption for TLS?',
    });
    const [annotated] = annotateTrendCoverage(
      [item],
      [
        {
          date: '2026-12-08',
          href: '/content/livestreams/2026-12-08/talking-points',
          title: 'Did AI Just Break Encryption?',
        },
      ],
    );
    expect(annotated.coveredBy?.date).toBe('2026-12-08');
  });
});

describe('parseYouTubeAtomFeed', () => {
  test('extracts video entries and views from Atom XML', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/">
  <entry>
    <yt:videoId>abc123XYZ01</yt:videoId>
    <title>Claude Code Replaces Our CRM</title>
    <published>2026-12-07T15:00:00+00:00</published>
    <author><name>Theo - t3.gg</name></author>
    <media:group>
      <media:description>Real production demo.</media:description>
      <media:thumbnail url="https://i.ytimg.com/vi/abc123XYZ01/hqdefault.jpg" />
      <media:community><media:statistics views="42000" /></media:community>
    </media:group>
  </entry>
</feed>`;
    const parsed = parseYouTubeAtomFeed(xml, 'Fallback', 'UC123');
    expect(parsed).toHaveLength(1);
    expect(parsed[0].videoId).toBe('abc123XYZ01');
    expect(parsed[0].views).toBe(42000);
    expect(parsed[0].author).toBe('Theo - t3.gg');
  });
});

describe('buildTrendsResponse', () => {
  test('distinguishes unconfigured sources from errors and keeps B2B show-fit topics', async () => {
    const res = await buildTrendsResponse([
      [
        'hackernews',
        async () => [
          makeItem({
            id: 'hn-b2b',
            score: 180,
            title:
              'We replaced our call center answering service and CRM with a self-hosted voice agent',
          }),
        ],
      ],
      [
        'x',
        async () => {
          throw new SourceUnconfiguredError('x');
        },
      ],
      [
        'reddit',
        async () => {
          throw new Error('403 blocked');
        },
      ],
    ]);

    expect(res.sources.hackernews).toBe('ok');
    expect(res.sources.x).toBe('unconfigured');
    expect(res.sources.reddit).toBe('error');
    expect(res.items.some((item) => item.id === 'hn-b2b')).toBe(true);
  });
});

describe('sortTrendItemsBy', () => {
  test('sorts by cluster size in clusters mode', () => {
    const a = makeItem({ clusterSize: 1, id: 'a', showScore: 80, title: 'A' });
    const b = makeItem({ clusterSize: 3, id: 'b', showScore: 40, title: 'B' });
    expect(sortTrendItemsBy([a, b], 'clusters')[0].id).toBe('b');
  });
});
