import type {
  DailyMetric,
  ErrorResponse,
  MultiChannelReport,
  PeriodTotals,
  ReauthRequiredResponse,
  TrafficSourceMetric,
  VideoStats,
} from '@shipshitshow/types';
import { type NextRequest, NextResponse } from 'next/server';
import type { AccountId } from '@/lib/accounts';
import { formatLocalDate, todayLocalDate } from '@/lib/date';
import { fetchSocialPerformance } from '@/lib/social/performance';
import { aggregateReach, type VideoReachSnapshot } from '@/lib/video-reach';
import { readVideoReach } from '@/lib/video-reach-store';
import {
  fetchChannelStats,
  fetchChannelVideos,
  fetchDailyMetrics,
  fetchTrafficSources,
  fetchVideoAnalytics,
} from '@/lib/youtube/client';
import {
  getAccessToken,
  getChannelConfigs,
  isYouTubeReauthError,
} from '@/lib/youtube/token';

function getEmptyReport(): MultiChannelReport {
  return {
    channels: [],
    daily_metrics: [],
    per_channel: {},
    social_status: [],
    social_videos: [],
    videos: [],
  };
}

function daysAgoDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return formatLocalDate(d);
}

function todayDate(): string {
  return todayLocalDate();
}

/** Combine daily metrics from multiple channels. CTR is weighted by impressions. */
function combineDailyMetrics(...metricSets: DailyMetric[][]): DailyMetric[] {
  const byDay = new Map<string, DailyMetric>();

  for (const metrics of metricSets) {
    for (const m of metrics) {
      const existing = byDay.get(m.day);
      if (existing) {
        const existingViews = existing.views;
        const totalViews = existingViews + m.views;
        existing.views = totalViews;
        existing.watch_time_minutes += m.watch_time_minutes;
        existing.subscribers_gained += m.subscribers_gained;
        existing.subscribers_lost =
          (existing.subscribers_lost ?? 0) + (m.subscribers_lost ?? 0);
        existing.likes += m.likes;
        // Weighted averages
        existing.avg_view_duration_seconds =
          totalViews > 0
            ? (existing.avg_view_duration_seconds * existingViews +
                m.avg_view_duration_seconds * m.views) /
              totalViews
            : 0;
        existing.avg_view_percentage =
          totalViews > 0
            ? (existing.avg_view_percentage * existingViews +
                m.avg_view_percentage * m.views) /
              totalViews
            : 0;
      } else {
        byDay.set(m.day, { ...m });
      }
    }
  }

  return Array.from(byDay.values()).sort((a, b) => a.day.localeCompare(b.day));
}

function summarizeDaily(metrics: DailyMetric[]): PeriodTotals {
  const views = metrics.reduce((sum, d) => sum + d.views, 0);
  const watch_time_minutes = metrics.reduce(
    (sum, d) => sum + d.watch_time_minutes,
    0,
  );
  const subscribers_gained = metrics.reduce(
    (sum, d) => sum + d.subscribers_gained,
    0,
  );
  const subscribers_lost = metrics.reduce(
    (sum, d) => sum + (d.subscribers_lost ?? 0),
    0,
  );
  const avg_view_percentage =
    metrics.length > 0
      ? metrics.reduce((sum, d) => sum + d.avg_view_percentage, 0) /
        metrics.length
      : 0;
  return {
    avg_view_percentage,
    subscribers_gained,
    subscribers_lost,
    views,
    watch_time_minutes,
  };
}

function combineTrafficSources(
  ...sets: TrafficSourceMetric[][]
): TrafficSourceMetric[] {
  const bySource = new Map<string, TrafficSourceMetric>();
  for (const list of sets) {
    for (const item of list) {
      const existing = bySource.get(item.source);
      if (existing) {
        existing.views += item.views;
        existing.watch_time_minutes += item.watch_time_minutes;
      } else {
        bySource.set(item.source, { ...item });
      }
    }
  }
  return Array.from(bySource.values()).sort((a, b) => b.views - a.views);
}

async function fetchChannelData(
  channelConfig: { id: string; label: string; refreshToken: string },
  startDate: string,
  endDate: string,
  prevStartDate: string,
  prevEndDate: string,
  reachSnapshot: VideoReachSnapshot,
) {
  const token = await getAccessToken(channelConfig);

  const [stats, videos, daily, prevDaily, trafficSources] = await Promise.all([
    fetchChannelStats(token, channelConfig.id),
    fetchChannelVideos(token, channelConfig.id),
    fetchDailyMetrics(token, channelConfig.id, startDate, endDate),
    fetchDailyMetrics(
      token,
      channelConfig.id,
      prevStartDate,
      prevEndDate,
    ).catch(() => [] as DailyMetric[]),
    fetchTrafficSources(token, channelConfig.id, startDate, endDate).catch(
      () => [] as TrafficSourceMetric[],
    ),
  ]);

  // Enrich videos with analytics data
  const videoIds = videos.map((v) => v.video_id);
  let enrichedVideos: VideoStats[] = videos;

  if (videoIds.length > 0) {
    const analytics = await fetchVideoAnalytics(
      token,
      channelConfig.id,
      videoIds,
      startDate,
      endDate,
    );
    // Impressions and CTR are not in the Analytics API; they come from the
    // stored daily Reporting API reach reports (see lib/video-reach.ts).
    const reach = aggregateReach(reachSnapshot, videoIds, startDate, endDate);

    enrichedVideos = videos.map((v) => {
      const a = analytics.get(v.video_id);
      const r = reach.get(v.video_id);
      return {
        ...v,
        channel_label: channelConfig.label,
        ctr: r?.ctr ?? v.ctr,
        impressions: r?.impressions ?? v.impressions,
        platform: 'youtube',
        subscribers_gained: a?.subscribers_gained ?? v.subscribers_gained,
        watch_time_minutes: a?.watch_time_minutes ?? v.watch_time_minutes,
      };
    });
  }

  return {
    daily,
    prevDaily,
    stats,
    trafficSources,
    videos: enrichedVideos,
  };
}

function describeFailure(label: string, reason: unknown): string {
  if (isYouTubeReauthError(reason)) {
    return `${label}: YouTube authentication expired. Reconnect this channel.`;
  }
  const message = reason instanceof Error ? reason.message : String(reason);
  const hint =
    reason instanceof Error && 'hint' in reason && reason.hint
      ? ` ${String(reason.hint)}`
      : '';
  return `${label}: ${message}${hint}`;
}

/** A channel with videos but no stored reach cursor has had no report yet. */
function reachWarnings(
  channels: Array<{ label: string }>,
  snapshot: VideoReachSnapshot,
): string[] {
  return channels
    .filter((channel) => !snapshot.cursors[channel.label])
    .map(
      (channel) =>
        `${channel.label}: no thumbnail reach reports have arrived yet, so impressions and CTR are blank. The daily sync creates the YouTube reporting job; its first report comes within 48 hours.`,
    );
}

/**
 * The analytics report of one account. The caller has already checked that the
 * user may open it. Instagram and TikTok are the show's, so only the show's
 * report carries them.
 */
export async function reportResponse(
  req: NextRequest,
  account: AccountId,
): Promise<NextResponse> {
  const days = Number(req.nextUrl.searchParams.get('days') ?? '30');
  const channels = await getChannelConfigs(account);
  const socialPerformance =
    account === 'show'
      ? fetchSocialPerformance()
      : Promise.resolve({ statuses: [], videos: [] });

  if (channels.length === 0) {
    const social = await socialPerformance;
    return NextResponse.json({
      ...getEmptyReport(),
      social_status: social.statuses,
      social_videos: social.videos,
    });
  }

  try {
    const startDate = daysAgoDate(days);
    const endDate = todayDate();
    const prevStartDate = daysAgoDate(days * 2);
    const prevEndDate = daysAgoDate(days + 1);
    const reachSnapshotPromise = readVideoReach({ account });

    // Fetch all channels in parallel (each with its own token). One channel
    // failing (an expired token) must not blank the other; it is reported in
    // `warnings` instead.
    const [settled, social, reachSnapshot] = await Promise.all([
      Promise.allSettled(
        channels.map(async (ch) =>
          fetchChannelData(
            ch,
            startDate,
            endDate,
            prevStartDate,
            prevEndDate,
            await reachSnapshotPromise,
          ),
        ),
      ),
      socialPerformance,
      reachSnapshotPromise,
    ]);

    const warnings: string[] = [];
    const failures = settled.flatMap((result, index) =>
      result.status === 'rejected'
        ? [{ label: channels[index].label, reason: result.reason }]
        : [],
    );
    // Every channel failing is a failed report, not an empty one.
    if (failures.length === channels.length) throw failures[0].reason;
    for (const failure of failures) {
      warnings.push(describeFailure(failure.label, failure.reason));
    }

    const perChannel: MultiChannelReport['per_channel'] = {};
    const allVideos: VideoStats[] = [];
    const allDailyMetrics: DailyMetric[][] = [];
    const allPrevDailyMetrics: DailyMetric[][] = [];
    const allTrafficSources: TrafficSourceMetric[][] = [];
    const allChannelStats = [];

    for (let i = 0; i < channels.length; i++) {
      const ch = channels[i];
      const outcome = settled[i];
      if (outcome.status === 'rejected') continue;
      const data = outcome.value;
      perChannel[ch.id] = {
        channel: data.stats,
        daily_metrics: data.daily,
        previous_period: summarizeDaily(data.prevDaily),
        traffic_sources: data.trafficSources,
        videos: data.videos,
      };
      allVideos.push(...data.videos);
      allDailyMetrics.push(data.daily);
      allPrevDailyMetrics.push(data.prevDaily);
      allTrafficSources.push(data.trafficSources);
      allChannelStats.push(data.stats);
    }

    allVideos.sort(
      (a, b) =>
        new Date(b.published_at).getTime() - new Date(a.published_at).getTime(),
    );

    const combinedPrev = combineDailyMetrics(...allPrevDailyMetrics);
    const report: MultiChannelReport = {
      channels: allChannelStats,
      daily_metrics: combineDailyMetrics(...allDailyMetrics),
      per_channel: perChannel,
      previous_period:
        combinedPrev.length > 0 ? summarizeDaily(combinedPrev) : undefined,
      social_status: social.statuses,
      social_videos: social.videos,
      traffic_sources: combineTrafficSources(...allTrafficSources),
      videos: allVideos,
    };
    const succeeded = channels.filter(
      (_, i) => settled[i].status === 'fulfilled',
    );
    warnings.push(...reachWarnings(succeeded, reachSnapshot));
    if (warnings.length > 0) report.warnings = warnings;

    return NextResponse.json(report, {
      // A report with warnings is not worth caching for five minutes.
      headers: {
        'Cache-Control':
          warnings.length > 0 || account !== 'show'
            ? 'no-store'
            : 'private, max-age=300',
      },
    });
  } catch (error) {
    if (isYouTubeReauthError(error)) {
      const response: ReauthRequiredResponse = {
        channelLabel: error.channelLabel ?? null,
        error: 'YouTube authentication expired. Reconnect YouTube to continue.',
        reauthRequired: true,
      };
      return NextResponse.json(response, { status: 401 });
    }
    const response: ErrorResponse =
      error instanceof Error
        ? {
            code:
              'code' in error && typeof error.code === 'string'
                ? error.code
                : undefined,
            error: error.message,
            hint:
              'hint' in error && typeof error.hint === 'string'
                ? error.hint
                : undefined,
          }
        : {
            error: 'Failed to load analytics report',
          };
    return NextResponse.json(response, { status: 503 });
  }
}
