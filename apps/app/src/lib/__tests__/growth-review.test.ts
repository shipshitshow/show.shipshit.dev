import { describe, expect, test } from 'bun:test';
import { buildGrowthReview, computeBeforeAfterCtr } from '@/lib/growth-review';
import { emptyReachSnapshot, mergeReachRows } from '@/lib/video-reach';
import type { VideoStat } from '@/lib/video-stats';
import {
  emptyStatsHistory,
  recordStatsCheckpoints,
  viewsAtAge,
  viewsGainedInWindow,
} from '@/lib/video-stats-history';

describe('video-stats-history', () => {
  test('records daily checkpoints and resolves 7-day views + window gains', () => {
    let history = emptyStatsHistory();
    history = recordStatsCheckpoints(
      history,
      { v1: { durationSeconds: 600, likes: 10, views: 100 } },
      '2026-11-01',
      '2026-11-01T05:00:00Z',
    );
    history = recordStatsCheckpoints(
      history,
      { v1: { durationSeconds: 600, likes: 50, views: 950 } },
      '2026-11-08',
      '2026-11-08T05:00:00Z',
    );
    history = recordStatsCheckpoints(
      history,
      { v1: { durationSeconds: 600, likes: 80, views: 1400 } },
      '2026-11-15',
      '2026-11-15T05:00:00Z',
    );

    expect(viewsAtAge(history, 'v1', '2026-11-01T16:00:00Z', 7)).toBe(950);
    expect(viewsGainedInWindow(history, 'v1', '2026-11-15', 7)).toBe(450);
  });
});

describe('buildGrowthReview', () => {
  test('marks <7d uploads as wait, detects outliers and unlist candidates', () => {
    const videos: Record<string, VideoStat> = {
      fresh: {
        channel: 'main',
        durationSeconds: 600,
        privacy: 'public',
        publishedAt: '2026-12-06T16:00:00Z',
        title: 'Fresh Video',
        views: 150,
      },
      hit: {
        channel: 'main',
        durationSeconds: 600,
        privacy: 'public',
        publishedAt: '2026-10-15T16:00:00Z',
        title: 'Outlier Operator Video',
        views: 4000,
      },
      mid1: {
        channel: 'main',
        durationSeconds: 600,
        privacy: 'public',
        publishedAt: '2026-10-20T16:00:00Z',
        title: 'Mid Video 1',
        views: 600,
      },
      mid2: {
        channel: 'main',
        durationSeconds: 600,
        privacy: 'public',
        publishedAt: '2026-10-27T16:00:00Z',
        title: 'Mid Video 2',
        views: 500,
      },
      oldLow: {
        channel: 'main',
        durationSeconds: 600,
        privacy: 'public',
        publishedAt: '2026-09-01T16:00:00Z',
        title: 'Old Low Views Video That Exceeds Forty Five Characters Easily',
        views: 22,
      },
      shortNoLink: {
        channel: 'main',
        durationSeconds: 75,
        privacy: 'public',
        publishedAt: '2026-11-20T16:00:00Z',
        title: 'AI Makes Employees Lazier',
        views: 1200,
      },
    };

    const report = buildGrowthReview({
      descriptionsById: { shortNoLink: 'Hot take #AI #Founders' },
      history: emptyStatsHistory(),
      now: new Date('2026-12-08T12:00:00Z'),
      reach: emptyReachSnapshot(),
      statsFetchedAt: '2026-12-08T05:00:00Z',
      videos,
    });

    const byId = new Map(report.rows.map((r) => [r.videoId, r]));
    expect(byId.get('fresh')?.verdict).toBe('wait');
    expect(byId.get('hit')?.verdict).toBe('outlier');
    expect(byId.get('oldLow')?.titleOverLimit).toBe(true);
    expect(byId.get('shortNoLink')?.type).toBe('short');
    expect(report.unlistCandidates.map((u) => u.videoId)).toEqual(['oldLow']);
    expect(report.shortsFunnelGaps.map((g) => g.videoId)).toEqual([
      'shortNoLink',
    ]);
  });

  test('computes before vs after CTR around a title/thumbnail change date', () => {
    const reach = mergeReachRows(
      emptyReachSnapshot(),
      [
        { ctr: 3.0, day: '2026-11-10', impressions: 1000, videoId: 'v1' },
        { ctr: 7.5, day: '2026-11-18', impressions: 2000, videoId: 'v1' },
      ],
      '2026-12-01',
    );
    const diff = computeBeforeAfterCtr(reach, 'v1', '2026-11-15', 14);
    expect(diff.beforeCtr).toBe(3);
    expect(diff.afterCtr).toBe(7.5);
    expect(diff.deltaPts).toBe(4.5);
  });
});
