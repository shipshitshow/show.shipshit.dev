/**
 * Daily per-video checkpoints (`[views, likes, comments]` per day) stored
 * alongside `video-stats` so the app can compute age-fair 24h / 7d / 28d
 * views without re-querying historical YouTube Analytics.
 */
import type { VideoStat } from './video-stats';

export const VIDEO_STATS_HISTORY_KEY = 'video-stats-history';
export const HISTORY_RETENTION_DAYS = 400;

/** [views, likes, comments] for one video on one ISO day. */
export type VideoCheckpoint = [number, number, number];

export interface VideoStatsHistory {
  /** Video id -> ISO day (YYYY-MM-DD) -> [views, likes, comments]. */
  days: Record<string, Record<string, VideoCheckpoint>>;
  updatedAt: string;
}

export function emptyStatsHistory(): VideoStatsHistory {
  return { days: {}, updatedAt: '' };
}

export function isVideoStatsHistory(
  value: unknown,
): value is VideoStatsHistory {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<VideoStatsHistory>;
  return (
    typeof candidate.updatedAt === 'string' &&
    typeof candidate.days === 'object' &&
    candidate.days !== null &&
    !Array.isArray(candidate.days)
  );
}

function shiftDay(isoDay: string, delta: number): string {
  const date = new Date(`${isoDay}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

/**
 * Appends today's checkpoint for every synced video and trims checkpoints
 * older than `HISTORY_RETENTION_DAYS`.
 */
export function recordStatsCheckpoints(
  previous: VideoStatsHistory,
  videos: Record<string, VideoStat>,
  day: string,
  nowIso: string,
): VideoStatsHistory {
  const days: VideoStatsHistory['days'] = {};
  for (const [videoId, perDay] of Object.entries(previous.days)) {
    days[videoId] = { ...perDay };
  }

  for (const [videoId, stat] of Object.entries(videos)) {
    days[videoId] ??= {};
    days[videoId][day] = [stat.views, stat.likes ?? 0, stat.comments ?? 0];
  }

  const cutoff = shiftDay(day, -HISTORY_RETENTION_DAYS);
  for (const [videoId, perDay] of Object.entries(days)) {
    for (const entryDay of Object.keys(perDay)) {
      if (entryDay < cutoff) delete perDay[entryDay];
    }
    if (Object.keys(perDay).length === 0) delete days[videoId];
  }

  return { days, updatedAt: nowIso };
}

/**
 * Returns the recorded view count closest to `publishedDay + targetAgeDays`
 * (within +/- 2 days tolerance), or null when no checkpoint exists near that
 * milestone.
 */
export function viewsAtAge(
  history: VideoStatsHistory,
  videoId: string,
  publishedAt: string | undefined,
  targetAgeDays: number,
  toleranceDays = 2,
): number | null {
  if (!publishedAt) return null;
  const perDay = history.days[videoId];
  if (!perDay) return null;

  const publishDay = publishedAt.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(publishDay)) return null;
  const targetMs = Date.parse(
    `${shiftDay(publishDay, targetAgeDays)}T00:00:00Z`,
  );
  if (!Number.isFinite(targetMs)) return null;

  let best: { diffMs: number; views: number } | null = null;
  const maxDiffMs = toleranceDays * 86_400_000;

  for (const [day, checkpoint] of Object.entries(perDay)) {
    const dayMs = Date.parse(`${day}T00:00:00Z`);
    if (!Number.isFinite(dayMs)) continue;
    const diffMs = Math.abs(dayMs - targetMs);
    if (diffMs <= maxDiffMs && (!best || diffMs < best.diffMs)) {
      best = { diffMs, views: checkpoint[0] };
    }
  }

  return best ? best.views : null;
}

/** Views gained over the last `windowDays` based on stored checkpoints. */
export function viewsGainedInWindow(
  history: VideoStatsHistory,
  videoId: string,
  today: string,
  windowDays = 7,
): number | null {
  const perDay = history.days[videoId];
  if (!perDay) return null;

  const days = Object.keys(perDay).sort();
  if (days.length < 2) return null;
  const latestDay = days[days.length - 1];
  const cutoff = shiftDay(today, -windowDays);

  let baselineDay: string | null = null;
  for (const day of days) {
    if (day <= cutoff) baselineDay = day;
    else break;
  }
  if (!baselineDay || baselineDay === latestDay) return null;

  const delta = perDay[latestDay][0] - perDay[baselineDay][0];
  return Math.max(0, delta);
}
