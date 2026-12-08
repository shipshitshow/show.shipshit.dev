import type { TrendItem, TrendSource } from '@shipshitshow/types';

export type TrendSortMode =
  | 'recommended'
  | 'velocity'
  | 'clusters'
  | 'fit'
  | 'newest';

const SCORE_UNITS: Record<TrendSource, number> = {
  github: 150,
  hackernews: 30,
  reddit: 40,
  watchlist: 15000,
  x: 120,
  youtube: 20000,
};

const COMMENT_UNITS: Record<TrendSource, number> = {
  github: 10,
  hackernews: 12,
  reddit: 15,
  watchlist: 30,
  x: 8,
  youtube: 40,
};

const MAX_AGE_HOURS: Record<TrendSource, number> = {
  github: 168,
  hackernews: 48,
  reddit: 72,
  watchlist: 240,
  x: 24,
  youtube: 96,
};

function getAgeHours(timestamp: string): number {
  const ageMs = Date.now() - new Date(timestamp).getTime();
  return Math.max(0, ageMs / (1000 * 60 * 60));
}

function hasMinimumTrendEngagement(item: TrendItem): boolean {
  const showScore = item.showScore ?? 0;

  switch (item.source) {
    case 'reddit':
      return showScore >= 45 || item.score >= 25 || item.commentCount >= 12;
    case 'hackernews':
      return showScore >= 45 || item.score >= 20 || item.commentCount >= 10;
    case 'youtube':
      return showScore >= 55 || item.score >= 10000 || item.commentCount >= 25;
    case 'watchlist':
      return (
        (item.outlierScore ?? 0) >= 1.5 || showScore >= 40 || item.score >= 5000
      );
    case 'github':
      return showScore >= 35 || item.score >= 80;
    case 'x':
      return showScore >= 55 || item.score >= 80 || item.commentCount >= 5;
    default:
      return true;
  }
}

function getTrendRank(item: TrendItem): number {
  const ageHours = getAgeHours(item.timestamp);
  const maxAge = MAX_AGE_HOURS[item.source];

  if (ageHours > maxAge) {
    return -1;
  }

  const normalizedScore = item.score / SCORE_UNITS[item.source];
  const normalizedComments = item.commentCount / COMMENT_UNITS[item.source];
  const discussionBoost =
    1 + Math.min(0.75, Math.log10(item.commentCount + 1) * 0.35);
  const freshness = Math.max(0.2, 1 - ageHours / maxAge);
  const breakingBoost = ageHours <= 6 ? 1.15 : 1;
  const showFitBoost = 1 + Math.min(1.5, (item.showScore ?? 0) / 70);
  const clusterBoost =
    (item.clusterSize ?? 1) >= 3
      ? 1.7
      : (item.clusterSize ?? 1) >= 2
        ? 1.35
        : 1;
  const outlierBoost =
    (item.outlierScore ?? 0) >= 2
      ? 1.4
      : (item.outlierScore ?? 0) >= 1.5
        ? 1.15
        : 1;

  return (
    (normalizedScore + normalizedComments) *
    discussionBoost *
    freshness *
    breakingBoost *
    showFitBoost *
    clusterBoost *
    outlierBoost
  );
}

export function sortTrendItems(items: TrendItem[]): TrendItem[] {
  return items.filter(hasMinimumTrendEngagement).sort((a, b) => {
    const rankDiff = getTrendRank(b) - getTrendRank(a);
    if (rankDiff !== 0) return rankDiff;

    const scoreDiff = b.score - a.score;
    if (scoreDiff !== 0) return scoreDiff;

    return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
  });
}

export function sortTrendItemsBy(
  items: TrendItem[],
  mode: TrendSortMode,
): TrendItem[] {
  const copy = [...items];
  switch (mode) {
    case 'velocity':
      return copy.sort(
        (a, b) =>
          (b.velocityPerHour ?? 0) / SCORE_UNITS[b.source] -
            (a.velocityPerHour ?? 0) / SCORE_UNITS[a.source] ||
          b.score - a.score,
      );
    case 'clusters':
      return copy.sort(
        (a, b) =>
          (b.clusterSize ?? 1) - (a.clusterSize ?? 1) ||
          (b.showScore ?? 0) - (a.showScore ?? 0) ||
          b.score - a.score,
      );
    case 'fit':
      return copy.sort(
        (a, b) =>
          (b.showScore ?? 0) - (a.showScore ?? 0) ||
          (b.outlierScore ?? 0) - (a.outlierScore ?? 0) ||
          b.score - a.score,
      );
    case 'newest':
      return copy.sort(
        (a, b) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
      );
    default:
      return copy;
  }
}
