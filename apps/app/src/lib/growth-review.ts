/**
 * Channel Growth Review computations (mirroring `$growth-review` and
 * `growth/growth-checklist.md` directly in the producer app).
 *
 * Pure and deterministic: operates on `video-stats`, `video-stats-history`,
 * and `video-reach` snapshots without calling YouTube.
 */
import type { ContentType } from './content-library';
import { classifyUpload, OUTLIER_THRESHOLD } from './content-library';
import {
  BENCHMARK_2027_NAMED_TOOL_MEDIAN,
  detectNamedTools,
  SHORTS_JAN_TEST_MAX_SECONDS,
} from './funnel-2027';
import { aggregateReach, type VideoReachSnapshot } from './video-reach';
import type { VideoStat } from './video-stats';
import {
  type VideoStatsHistory,
  viewsAtAge,
  viewsGainedInWindow,
} from './video-stats-history';

export type CohortVerdict = 'outlier' | 'on_track' | 'below_median' | 'wait';

export interface GrowthVideoRow {
  ageDays: number;
  channel: 'main' | 'clips';
  ctr: number | null;
  durationSeconds: number;
  impressions: number | null;
  likesPerThousand: number | null;
  namedTools: string[];
  peerCount: number;
  peerRatio: number | null;
  publishedAt: string;
  thumbnailUrl: string;
  title: string;
  titleLength: number;
  titleOverLimit: boolean;
  type: ContentType;
  verdict: CohortVerdict;
  videoId: string;
  views: number;
  views7d: number | null;
  viewsGained7d: number | null;
  viewsPerDay: number;
}

export interface FormatBreakdown {
  count: number;
  medianCtr: number | null;
  medianViews: number;
  totalViews: number;
  type: ContentType;
}

export interface UnlistCandidate {
  ageDays: number;
  channel: 'main' | 'clips';
  publishedAt: string;
  title: string;
  type: ContentType;
  videoId: string;
  views: number;
}

export interface ShortsFunnelGap {
  ageDays: number;
  publishedAt: string;
  reason: string;
  title: string;
  videoId: string;
  views: number;
}

export interface BeforeAfterCtr {
  afterCtr: number | null;
  afterImpressions: number;
  beforeCtr: number | null;
  beforeImpressions: number;
  changeDate: string;
  deltaPts: number | null;
  videoId: string;
}

export interface NamedToolSplitBucket {
  count: number;
  label: string;
  medianViews: number;
  totalViews: number;
}

export interface ShortsLengthBucket {
  bucket: 'under_35s' | '36_to_60s' | 'over_60s';
  count: number;
  label: string;
  medianViews: number;
  totalViews: number;
}

export interface WeeklyFunnelRow {
  anchorTitle: string;
  hasNamedTool: boolean;
  liveCount: number;
  liveViews: number;
  meetsBenchmark: boolean;
  shortsCount: number;
  shortsViews: number;
  totalViews: number;
  videoCount: number;
  videoViews: number;
  weekStart: string;
}

export interface GrowthReviewReport {
  formatBreakdown: FormatBreakdown[];
  generatedAt: string;
  historyDaysTracked: number;
  namedToolSplit: NamedToolSplitBucket[];
  rows: GrowthVideoRow[];
  shortsFunnelGaps: ShortsFunnelGap[];
  shortsLengthSplit: ShortsLengthBucket[];
  statsFetchedAt: string | null;
  unlistCandidates: UnlistCandidate[];
  weeklyFunnel: WeeklyFunnelRow[];
}

const MIN_AGE_FOR_VERDICT_DAYS = 7;
const UNLIST_MIN_AGE_DAYS = 28;
const UNLIST_MAX_VIEWS = 50;
const TITLE_HARD_LIMIT = 45;

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function shiftDay(isoDay: string, delta: number): string {
  const date = new Date(`${isoDay}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

/** Monday (YYYY-MM-DD) of the ISO week containing `isoDate`. */
function weekStartMonday(isoDate: string): string {
  const day = isoDate.slice(0, 10);
  const date = new Date(`${day}T00:00:00Z`);
  if (!Number.isFinite(date.getTime())) return day;
  const dow = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - dow);
  return date.toISOString().slice(0, 10);
}

/**
 * Compares CTR in the `windowDays` immediately before `changeDate` against
 * `windowDays` after `changeDate` using stored daily reach reports.
 */
export function computeBeforeAfterCtr(
  reach: VideoReachSnapshot,
  videoId: string,
  changeDate: string,
  windowDays = 14,
): BeforeAfterCtr {
  const beforeStart = shiftDay(changeDate, -windowDays);
  const beforeEnd = shiftDay(changeDate, -1);
  const afterStart = changeDate;
  const afterEnd = shiftDay(changeDate, windowDays - 1);

  const before = aggregateReach(reach, [videoId], beforeStart, beforeEnd).get(
    videoId,
  );
  const after = aggregateReach(reach, [videoId], afterStart, afterEnd).get(
    videoId,
  );

  const beforeCtr = before ? Number(before.ctr.toFixed(2)) : null;
  const afterCtr = after ? Number(after.ctr.toFixed(2)) : null;
  const deltaPts =
    beforeCtr !== null && afterCtr !== null
      ? Number((afterCtr - beforeCtr).toFixed(2))
      : null;

  return {
    afterCtr,
    afterImpressions: after?.impressions ?? 0,
    beforeCtr,
    beforeImpressions: before?.impressions ?? 0,
    changeDate,
    deltaPts,
    videoId,
  };
}

export function buildGrowthReview({
  descriptionsById = {},
  history,
  now = new Date(),
  reach,
  statsFetchedAt,
  videos,
}: {
  descriptionsById?: Record<string, string>;
  history: VideoStatsHistory;
  now?: Date;
  reach: VideoReachSnapshot;
  statsFetchedAt: string | null;
  videos: Record<string, VideoStat>;
}): GrowthReviewReport {
  const today = now.toISOString().slice(0, 10);
  const nowMs = now.getTime();
  const entries = Object.entries(videos).filter(
    ([, stat]) => !stat.privacy || stat.privacy === 'public',
  );

  const videoIds = entries.map(([id]) => id);
  const lifetimeReach = aggregateReach(reach, videoIds, '2020-01-01', today);

  // Build peer medians per (channel, type) among uploads >= 7 days old.
  const peerGroups = new Map<string, number[]>();
  const intermediate = entries.map(([videoId, stat]) => {
    const channel: 'main' | 'clips' =
      stat.channel === 'clips' ? 'clips' : 'main';
    const type = classifyUpload(stat);
    const publishedAt = stat.publishedAt ?? '';
    const publishedMs = publishedAt ? Date.parse(publishedAt) : Number.NaN;
    const ageDays = Number.isFinite(publishedMs)
      ? Math.max(0, Math.floor((nowMs - publishedMs) / 86_400_000))
      : 0;
    const views7d = viewsAtAge(history, videoId, publishedAt, 7);
    const viewsGained7d = viewsGainedInWindow(history, videoId, today, 7);

    if (ageDays >= MIN_AGE_FOR_VERDICT_DAYS) {
      const key = `${channel}:${type}`;
      const list = peerGroups.get(key) ?? [];
      list.push(stat.views);
      peerGroups.set(key, list);
    }

    return {
      ageDays,
      channel,
      publishedAt,
      stat,
      type,
      videoId,
      views7d,
      viewsGained7d,
    };
  });

  const rows: GrowthVideoRow[] = intermediate
    .map((entry) => {
      const groupKey = `${entry.channel}:${entry.type}`;
      const peers = peerGroups.get(groupKey) ?? [];
      const typical = peers.length >= 3 ? median(peers) : 0;
      const peerRatio =
        entry.ageDays >= MIN_AGE_FOR_VERDICT_DAYS && typical > 0
          ? Math.round((entry.stat.views / typical) * 10) / 10
          : null;

      let verdict: CohortVerdict = 'wait';
      if (entry.ageDays >= MIN_AGE_FOR_VERDICT_DAYS) {
        if (peerRatio !== null && peerRatio >= OUTLIER_THRESHOLD) {
          verdict = 'outlier';
        } else if (peerRatio !== null && peerRatio >= 0.85) {
          verdict = 'on_track';
        } else if (peerRatio !== null) {
          verdict = 'below_median';
        }
      }

      const r = lifetimeReach.get(entry.videoId);
      const title = entry.stat.title ?? entry.videoId;
      const likesPerThousand =
        entry.stat.views > 0 && entry.stat.likes !== undefined
          ? Math.round((entry.stat.likes / entry.stat.views) * 1000 * 10) / 10
          : null;

      return {
        ageDays: entry.ageDays,
        channel: entry.channel,
        ctr: r ? Number(r.ctr.toFixed(1)) : null,
        durationSeconds: entry.stat.durationSeconds ?? 0,
        impressions: r ? r.impressions : null,
        likesPerThousand,
        namedTools: detectNamedTools(title),
        peerCount: peers.length,
        peerRatio,
        publishedAt: entry.publishedAt,
        thumbnailUrl:
          entry.stat.thumbnail ??
          `https://i.ytimg.com/vi/${entry.videoId}/mqdefault.jpg`,
        title,
        titleLength: title.length,
        titleOverLimit: title.length > TITLE_HARD_LIMIT,
        type: entry.type,
        verdict,
        videoId: entry.videoId,
        views: entry.stat.views,
        views7d: entry.views7d,
        viewsGained7d: entry.viewsGained7d,
        viewsPerDay:
          entry.ageDays > 0
            ? Math.round((entry.stat.views / entry.ageDays) * 10) / 10
            : entry.stat.views,
      };
    })
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

  // Format breakdown across main channel uploads
  const formatBreakdown: FormatBreakdown[] = (
    ['video', 'livestream', 'short'] as ContentType[]
  ).map((type) => {
    const group = rows.filter((row) => row.type === type);
    const ctrs = group
      .map((row) => row.ctr)
      .filter((v): v is number => v !== null);
    return {
      count: group.length,
      medianCtr: ctrs.length > 0 ? Number(median(ctrs).toFixed(1)) : null,
      medianViews: Math.round(median(group.map((row) => row.views))),
      totalViews: group.reduce((sum, row) => sum + row.views, 0),
      type,
    };
  });

  // Unlist candidates: public, < 50 views, > 28 days old (growth-checklist.md)
  const unlistCandidates: UnlistCandidate[] = rows
    .filter(
      (row) =>
        row.ageDays > UNLIST_MIN_AGE_DAYS && row.views < UNLIST_MAX_VIEWS,
    )
    .map((row) => ({
      ageDays: row.ageDays,
      channel: row.channel,
      publishedAt: row.publishedAt,
      title: row.title,
      type: row.type,
      videoId: row.videoId,
      views: row.views,
    }))
    .sort((a, b) => a.views - b.views);

  // Shorts -> Full Episode funnel guard (flags public main-channel Shorts with
  // no full episode YouTube URL in description when descriptions are known)
  const shortsFunnelGaps: ShortsFunnelGap[] = rows
    .filter((row) => row.type === 'short' && row.channel === 'main')
    .flatMap((row) => {
      const desc = descriptionsById[row.videoId];
      if (desc === undefined) return [];
      const hasEpisodeLink =
        /https?:\/\/(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/)/i.test(
          desc,
        );
      if (hasEpisodeLink) return [];
      return [
        {
          ageDays: row.ageDays,
          publishedAt: row.publishedAt,
          reason: 'Description has no link to the full episode',
          title: row.title,
          videoId: row.videoId,
          views: row.views,
        },
      ];
    });

  const uniqueDays = new Set<string>();
  for (const perDay of Object.values(history.days)) {
    for (const day of Object.keys(perDay)) uniqueDays.add(day);
  }

  // 2027 Lever 1: Named tool vs generic long-form uploads (main channel)
  const mainLongForm = rows.filter(
    (row) => row.channel === 'main' && row.type !== 'short',
  );
  const namedRows = mainLongForm.filter((row) => row.namedTools.length > 0);
  const genericRows = mainLongForm.filter((row) => row.namedTools.length === 0);
  const namedToolSplit: NamedToolSplitBucket[] = [
    {
      count: namedRows.length,
      label: 'Named tool in title',
      medianViews: Math.round(median(namedRows.map((r) => r.views))),
      totalViews: namedRows.reduce((sum, r) => sum + r.views, 0),
    },
    {
      count: genericRows.length,
      label: 'Generic / no tool',
      medianViews: Math.round(median(genericRows.map((r) => r.views))),
      totalViews: genericRows.reduce((sum, r) => sum + r.views, 0),
    },
  ];

  // 2027 Lever 2: Shorts length test (<=35s vs 36-60s vs >60s, main channel)
  const mainShorts = rows.filter(
    (row) => row.channel === 'main' && row.type === 'short',
  );
  const shortUnder35 = mainShorts.filter(
    (r) =>
      r.durationSeconds > 0 && r.durationSeconds <= SHORTS_JAN_TEST_MAX_SECONDS,
  );
  const short36To60 = mainShorts.filter(
    (r) =>
      r.durationSeconds > SHORTS_JAN_TEST_MAX_SECONDS &&
      r.durationSeconds <= 60,
  );
  const shortOver60 = mainShorts.filter((r) => r.durationSeconds > 60);
  const shortsLengthSplit: ShortsLengthBucket[] = [
    {
      bucket: 'under_35s',
      count: shortUnder35.length,
      label: `≤${SHORTS_JAN_TEST_MAX_SECONDS}s (Jan test)`,
      medianViews: Math.round(median(shortUnder35.map((r) => r.views))),
      totalViews: shortUnder35.reduce((sum, r) => sum + r.views, 0),
    },
    {
      bucket: '36_to_60s',
      count: short36To60.length,
      label: '36–60s',
      medianViews: Math.round(median(short36To60.map((r) => r.views))),
      totalViews: short36To60.reduce((sum, r) => sum + r.views, 0),
    },
    {
      bucket: 'over_60s',
      count: shortOver60.length,
      label: '>60s',
      medianViews: Math.round(median(shortOver60.map((r) => r.views))),
      totalViews: shortOver60.reduce((sum, r) => sum + r.views, 0),
    },
  ];

  // 2027 Weekly Funnel Rollup: group each ISO week's main-channel uploads
  const weekBuckets = new Map<string, GrowthVideoRow[]>();
  for (const row of rows) {
    if (row.channel !== 'main' || !row.publishedAt) continue;
    const wk = weekStartMonday(row.publishedAt);
    const list = weekBuckets.get(wk) ?? [];
    list.push(row);
    weekBuckets.set(wk, list);
  }
  const weeklyFunnel: WeeklyFunnelRow[] = Array.from(weekBuckets.entries())
    .map(([weekStart, items]) => {
      const lives = items.filter((r) => r.type === 'livestream');
      const videos = items.filter((r) => r.type === 'video');
      const shorts = items.filter((r) => r.type === 'short');
      const anchor =
        videos[0] ??
        lives[0] ??
        [...items].sort((a, b) => b.views - a.views)[0];
      const liveViews = lives.reduce((s, r) => s + r.views, 0);
      const videoViews = videos.reduce((s, r) => s + r.views, 0);
      const shortsViews = shorts.reduce((s, r) => s + r.views, 0);
      const bestLongForm = Math.max(
        0,
        ...videos.map((r) => r.views),
        ...lives.map((r) => r.views),
      );
      return {
        anchorTitle: anchor?.title ?? weekStart,
        hasNamedTool: items.some(
          (r) => r.type !== 'short' && r.namedTools.length > 0,
        ),
        liveCount: lives.length,
        liveViews,
        meetsBenchmark: bestLongForm >= BENCHMARK_2027_NAMED_TOOL_MEDIAN,
        shortsCount: shorts.length,
        shortsViews,
        totalViews: liveViews + videoViews + shortsViews,
        videoCount: videos.length,
        videoViews,
        weekStart,
      };
    })
    .sort((a, b) => b.weekStart.localeCompare(a.weekStart))
    .slice(0, 12);

  return {
    formatBreakdown,
    generatedAt: now.toISOString(),
    historyDaysTracked: uniqueDays.size,
    namedToolSplit,
    rows,
    shortsFunnelGaps,
    shortsLengthSplit,
    statsFetchedAt,
    unlistCandidates,
    weeklyFunnel,
  };
}
