import type { TrendItem } from '@shipshitshow/types';

export interface WatchlistChannel {
  channelId: string;
  label: string;
}

/**
 * Curated AI/founder/builder YouTube channels monitored via zero-quota Atom
 * RSS feeds (`youtube.com/feeds/videos.xml?channel_id=...`). Optional
 * `videos.list` enrichment costs 1 quota unit per 50 videos instead of 100
 * units per `search.list` call.
 */
export const DEFAULT_WATCHLIST_CHANNELS: readonly WatchlistChannel[] = [
  { channelId: 'UCbRP3c757lWg9M-U7TyEkXA', label: 'Theo - t3.gg' },
  { channelId: 'UCsBjURrPoezykLs9EqgamOA', label: 'Fireship' },
  { channelId: 'UCawZsQWqfGSbCI5yjkdVkTA', label: 'Matthew Berman' },
  { channelId: 'UC0m-80FnNY2Qb7obvTL_2fA', label: 'Greg Isenberg' },
  { channelId: 'UCui4jxDaMb53Gdh-9epic9A', label: 'AI Jason' },
  { channelId: 'UC4JX40jDee_tINbkjycV4Sg', label: 'Tech With Tim' },
  { channelId: 'UCUyeluBRhGPCW4rPe_UvBZQ', label: 'ThePrimeTime' },
  { channelId: 'UC2D2CMWXMOVWx7giW1n3LIg', label: 'Liam Ottley' },
];

export interface WatchlistSourceOptions {
  accessToken?: string;
  apiKey?: string;
  channels?: readonly WatchlistChannel[];
  maxAgeDays?: number;
}

interface ParsedFeedEntry {
  author: string;
  channelId: string;
  published: string;
  summary?: string;
  thumbnail?: string;
  title: string;
  url: string;
  videoId: string;
  views: number;
}

function decodeXml(value: string): string {
  return value
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&apos;', "'")
    .trim();
}

function matchTag(block: string, tag: string): string | undefined {
  const match = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`));
  return match ? decodeXml(match[1]) : undefined;
}

/** Parse a YouTube channel Atom XML feed into video entries. */
export function parseYouTubeAtomFeed(
  xml: string,
  fallbackAuthor: string,
  channelId: string,
): ParsedFeedEntry[] {
  const entries: ParsedFeedEntry[] = [];
  const entryRegex = /<entry>([\s\S]*?)<\/entry>/g;
  let match = entryRegex.exec(xml);
  while (match) {
    const block = match[1];
    const videoId = matchTag(block, 'yt:videoId');
    const title = matchTag(block, 'title');
    const published = matchTag(block, 'published');
    if (videoId && title && published) {
      const author = matchTag(block, 'name') || fallbackAuthor;
      const summary = matchTag(block, 'media:description')?.slice(0, 240);
      const thumbMatch = block.match(/<media:thumbnail[^>]*url="([^"]+)"/);
      const viewsMatch = block.match(/<media:statistics[^>]*views="(\d+)"/);
      entries.push({
        author,
        channelId,
        published,
        summary: summary || undefined,
        thumbnail: thumbMatch
          ? decodeXml(thumbMatch[1])
          : `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
        title,
        url: `https://www.youtube.com/watch?v=${videoId}`,
        videoId,
        views: viewsMatch ? Number.parseInt(viewsMatch[1], 10) || 0 : 0,
      });
    }
    match = entryRegex.exec(xml);
  }
  return entries;
}

function median(values: number[]): number {
  const positive = values.filter((v) => v > 0).sort((a, b) => a - b);
  if (positive.length < 3) return 0;
  const mid = Math.floor(positive.length / 2);
  return positive.length % 2
    ? positive[mid]
    : (positive[mid - 1] + positive[mid]) / 2;
}

async function fetchChannelRss(
  channel: WatchlistChannel,
): Promise<ParsedFeedEntry[]> {
  const url = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channel.channelId)}`;
  const res = await fetch(url, {
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    throw new Error(`Watchlist RSS failed for ${channel.label}: ${res.status}`);
  }
  return parseYouTubeAtomFeed(
    await res.text(),
    channel.label,
    channel.channelId,
  );
}

async function enrichVideoStats(
  videoIds: string[],
  auth: { accessToken?: string; apiKey?: string },
): Promise<Map<string, { comments: number; views: number }>> {
  const map = new Map<string, { comments: number; views: number }>();
  if ((!auth.accessToken && !auth.apiKey) || videoIds.length === 0) return map;

  for (let i = 0; i < videoIds.length; i += 50) {
    const slice = videoIds.slice(i, i + 50);
    const params = new URLSearchParams({
      id: slice.join(','),
      part: 'statistics',
    });
    if (auth.apiKey) params.set('key', auth.apiKey);
    const res = await fetch(
      `https://www.googleapis.com/youtube/v3/videos?${params}`,
      {
        headers: auth.accessToken
          ? { Authorization: `Bearer ${auth.accessToken}` }
          : undefined,
        signal: AbortSignal.timeout(10_000),
      },
    );
    if (!res.ok) continue;
    const data = (await res.json()) as {
      items?: Array<{
        id: string;
        statistics?: { commentCount?: string; viewCount?: string };
      }>;
    };
    for (const item of data.items ?? []) {
      map.set(item.id, {
        comments:
          Number.parseInt(item.statistics?.commentCount ?? '0', 10) || 0,
        views: Number.parseInt(item.statistics?.viewCount ?? '0', 10) || 0,
      });
    }
  }
  return map;
}

export async function fetchWatchlistTrending({
  accessToken,
  apiKey,
  channels = DEFAULT_WATCHLIST_CHANNELS,
  maxAgeDays = 10,
}: WatchlistSourceOptions = {}): Promise<TrendItem[]> {
  const results = await Promise.allSettled(
    channels.map((channel) => fetchChannelRss(channel)),
  );

  const byChannel: ParsedFeedEntry[][] = [];
  let succeeded = 0;
  for (const result of results) {
    if (result.status !== 'fulfilled') continue;
    succeeded++;
    byChannel.push(result.value);
  }
  if (channels.length > 0 && succeeded === 0) {
    throw new Error('Watchlist RSS failed for all channels');
  }

  const cutoffMs = Date.now() - maxAgeDays * 86_400_000;
  const recentIds = byChannel
    .flat()
    .filter((entry) => Date.parse(entry.published) >= cutoffMs)
    .map((entry) => entry.videoId);
  const enriched = await enrichVideoStats(recentIds, { accessToken, apiKey });

  const items: TrendItem[] = [];
  for (const entries of byChannel) {
    const channelViews = entries.map(
      (entry) => enriched.get(entry.videoId)?.views ?? entry.views,
    );
    const typical = median(channelViews);

    for (const entry of entries) {
      if (Date.parse(entry.published) < cutoffMs) continue;
      const stats = enriched.get(entry.videoId);
      const views = stats?.views ?? entry.views;
      const comments = stats?.comments ?? 0;
      const outlierScore =
        typical > 0 && views > 0
          ? Math.round((views / typical) * 10) / 10
          : undefined;

      items.push({
        author: entry.author,
        commentCount: comments,
        id: `wl-${entry.videoId}`,
        outlierScore,
        score: views,
        source: 'watchlist',
        summary: entry.summary,
        thumbnail: entry.thumbnail,
        timestamp: entry.published,
        title: entry.title,
        url: entry.url,
      });
    }
  }

  return items;
}
