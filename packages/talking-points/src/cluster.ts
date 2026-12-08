import type {
  TrendCoverageMatch,
  TrendItem,
  TrendSource,
} from '@shipshitshow/types';
import { slugify } from './items';

const STOP_WORDS = new Set([
  'about',
  'after',
  'again',
  'against',
  'all',
  'also',
  'and',
  'are',
  'been',
  'before',
  'being',
  'best',
  'built',
  'but',
  'can',
  'could',
  'did',
  'does',
  'dont',
  'every',
  'first',
  'for',
  'from',
  'get',
  'getting',
  'going',
  'good',
  'great',
  'has',
  'have',
  'here',
  'how',
  'into',
  'its',
  'just',
  'know',
  'like',
  'make',
  'making',
  'more',
  'most',
  'new',
  'not',
  'now',
  'off',
  'one',
  'only',
  'open',
  'our',
  'out',
  'over',
  'people',
  'really',
  'right',
  'said',
  'same',
  'see',
  'should',
  'show',
  'some',
  'still',
  'stop',
  'than',
  'that',
  'the',
  'their',
  'them',
  'then',
  'there',
  'these',
  'they',
  'thing',
  'things',
  'think',
  'this',
  'those',
  'time',
  'today',
  'tool',
  'tools',
  'using',
  'very',
  'want',
  'was',
  'way',
  'week',
  'were',
  'what',
  'when',
  'where',
  'which',
  'while',
  'who',
  'why',
  'will',
  'with',
  'work',
  'working',
  'would',
  'year',
  'years',
  'you',
  'your',
]);

export function significantTokens(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .map((token) => token.replace(/^-+|-+$/g, ''))
    .filter((token) => token.length >= 3 && !STOP_WORDS.has(token));
  return new Set(words);
}

function overlapStats(
  a: Set<string>,
  b: Set<string>,
): {
  jaccard: number;
  shared: number;
} {
  if (a.size === 0 || b.size === 0) return { jaccard: 0, shared: 0 };
  let shared = 0;
  for (const token of a) {
    if (b.has(token)) shared++;
  }
  const union = a.size + b.size - shared;
  return { jaccard: union > 0 ? shared / union : 0, shared };
}

/**
 * Groups items from different sources covering the same story and annotates
 * every item in a multi-source cluster with `clusterId`, `clusterSources`, and
 * `clusterSize`. Pure and deterministic.
 */
export function clusterTrendItems(items: TrendItem[]): TrendItem[] {
  const tokenSets = items.map((item) => significantTokens(item.title));
  const parent = items.map((_, index) => index);

  function find(i: number): number {
    let root = i;
    while (parent[root] !== root) root = parent[root];
    let cur = i;
    while (parent[cur] !== root) {
      const next = parent[cur];
      parent[cur] = root;
      cur = next;
    }
    return root;
  }

  function union(a: number, b: number) {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  }

  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const { jaccard, shared } = overlapStats(tokenSets[i], tokenSets[j]);
      if (shared >= 3 || (shared >= 2 && jaccard >= 0.34)) {
        union(i, j);
      }
    }
  }

  const groups = new Map<number, number[]>();
  for (let i = 0; i < items.length; i++) {
    const root = find(i);
    const members = groups.get(root);
    if (members) members.push(i);
    else groups.set(root, [i]);
  }

  const result = items.map((item) => ({ ...item }));

  for (const members of groups.values()) {
    const sources = Array.from(
      new Set(members.map((index) => items[index].source)),
    ) as TrendSource[];
    if (sources.length < 2) continue;

    const lead = items[members[0]];
    const clusterId = `cluster-${slugify(lead.title, 40) || members[0]}`;
    for (const index of members) {
      result[index].clusterId = clusterId;
      result[index].clusterSources = sources;
      result[index].clusterSize = sources.length;
    }
  }

  return result;
}

export interface PreviousTrendSnapshot {
  fetchedAt: string;
  scores: Record<string, number>;
}

/**
 * Computes engagement velocity (score per hour). Uses the delta against a
 * previous snapshot when the item was seen before and >= 15 minutes elapsed;
 * otherwise falls back to `score / max(1, ageHours)`.
 */
export function annotateTrendVelocity(
  items: TrendItem[],
  previous?: PreviousTrendSnapshot | null,
  nowMs: number = Date.now(),
): TrendItem[] {
  const prevMs = previous ? Date.parse(previous.fetchedAt) : Number.NaN;
  const elapsedHours =
    Number.isFinite(prevMs) && nowMs > prevMs
      ? (nowMs - prevMs) / 3_600_000
      : 0;

  return items.map((item) => {
    const prevScore =
      elapsedHours >= 0.25 ? previous?.scores[item.id] : undefined;
    if (prevScore !== undefined && item.score >= prevScore) {
      const velocity =
        Math.round(((item.score - prevScore) / elapsedHours) * 10) / 10;
      return { ...item, velocityPerHour: velocity };
    }

    const publishedMs = Date.parse(item.timestamp);
    const ageHours = Number.isFinite(publishedMs)
      ? Math.max(1, (nowMs - publishedMs) / 3_600_000)
      : 24;
    const velocity = Math.round((item.score / ageHours) * 10) / 10;
    return { ...item, velocityPerHour: velocity };
  });
}

/**
 * Flags trends that strongly overlap a past episode title so hosts immediately
 * know whether a topic is net-new or a follow-up angle.
 */
export function annotateTrendCoverage(
  items: TrendItem[],
  episodes: readonly TrendCoverageMatch[],
): TrendItem[] {
  if (episodes.length === 0) return items;
  const indexed = episodes.map((episode) => ({
    episode,
    tokens: significantTokens(episode.title),
  }));

  return items.map((item) => {
    const itemTokens = significantTokens(item.title);
    let best: { match: TrendCoverageMatch; score: number } | null = null;
    for (const entry of indexed) {
      const { jaccard, shared } = overlapStats(itemTokens, entry.tokens);
      if (shared >= 3 || (shared >= 2 && jaccard >= 0.35)) {
        const rank = shared + jaccard;
        if (!best || rank > best.score) {
          best = { match: entry.episode, score: rank };
        }
      }
    }
    return best ? { ...item, coveredBy: best.match } : item;
  });
}
