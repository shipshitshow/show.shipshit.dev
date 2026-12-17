'use client';

import { Button, cn } from '@shipshitshow/ui';
import { useState } from 'react';
import { FilterSelect } from '@/components/FilterSelect';
import { StatCard } from '@/components/StatCard';
import type { ContentType } from '@/lib/content-library';
import { formatNumber } from '@/lib/format';
import { BENCHMARK_2027_NAMED_TOOL_MEDIAN } from '@/lib/funnel-2027';
import type {
  CohortVerdict,
  GrowthReviewReport,
  GrowthVideoRow,
} from '@/lib/growth-review';
import { useCachedReport } from '@/lib/use-cached-report';

type TypeFilter = 'all' | ContentType;
type GrowthSort = 'latest' | 'ratio' | 'views7d' | 'ctr' | 'views';

const TYPE_OPTIONS: Array<{ label: string; value: TypeFilter }> = [
  { label: 'All types', value: 'all' },
  { label: 'Videos', value: 'video' },
  { label: 'Livestreams', value: 'livestream' },
  { label: 'Shorts', value: 'short' },
];

const SORT_OPTIONS: Array<{ label: string; value: GrowthSort }> = [
  { label: 'Latest', value: 'latest' },
  { label: 'Peer ratio', value: 'ratio' },
  { label: '7-day views', value: 'views7d' },
  { label: 'CTR', value: 'ctr' },
  { label: 'Lifetime views', value: 'views' },
];

const VERDICT_META: Record<CohortVerdict, { badge: string; label: string }> = {
  below_median: {
    badge: 'border-accent-red/30 bg-accent-red/10 text-accent-red',
    label: 'Below median',
  },
  on_track: {
    badge: 'border-surface-border bg-surface-elevated text-text-secondary',
    label: 'On track',
  },
  outlier: {
    badge: 'border-green-500/30 bg-green-500/10 text-green-400',
    label: 'Outlier',
  },
  wait: {
    badge: 'border-dashed border-surface-border text-text-muted',
    label: 'Wait (<7d)',
  },
};

const FORMAT_LABELS: Record<ContentType, string> = {
  livestream: 'Livestreams',
  short: 'Shorts',
  video: 'Edited Videos',
};

function sortRows(rows: GrowthVideoRow[], sort: GrowthSort): GrowthVideoRow[] {
  const copy = [...rows];
  switch (sort) {
    case 'ratio':
      return copy.sort((a, b) => (b.peerRatio ?? -1) - (a.peerRatio ?? -1));
    case 'views7d':
      return copy.sort((a, b) => (b.views7d ?? -1) - (a.views7d ?? -1));
    case 'ctr':
      return copy.sort((a, b) => (b.ctr ?? -1) - (a.ctr ?? -1));
    case 'views':
      return copy.sort((a, b) => b.views - a.views);
    default:
      return copy.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  }
}

export function GrowthReviewClient() {
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [sort, setSort] = useState<GrowthSort>('latest');

  const { cachedAt, error, loading, refresh, report } =
    useCachedReport<GrowthReviewReport>({
      cacheKey: 'growth-review',
      failure: 'Failed to load growth review',
      reauthNext: () => window.location.pathname,
      url: '/api/growth-review',
    });

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-24">
        <p className="text-sm text-accent-red">{error.error}</p>
        <Button onClick={() => refresh()} className="text-xs">
          Retry
        </Button>
      </div>
    );
  }

  const rows = sortRows(
    (report?.rows ?? []).filter(
      (row) => typeFilter === 'all' || row.type === typeFilter,
    ),
    sort,
  );
  const outliersCount = (report?.rows ?? []).filter(
    (r) => r.verdict === 'outlier',
  ).length;
  const overTitleCount = (report?.rows ?? []).filter(
    (r) => r.titleOverLimit,
  ).length;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-text-primary">Growth Review</h2>
          <p className="mt-0.5 text-sm text-text-muted">
            Age-fair cohort scorecard, format benchmarks, and unlist hygiene
            {cachedAt
              ? ` · cached ${new Date(cachedAt).toLocaleTimeString()}`
              : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <FilterSelect
            label="Type"
            value={typeFilter}
            onChange={setTypeFilter}
            options={TYPE_OPTIONS}
          />
          <FilterSelect
            label="Sort"
            value={sort}
            onChange={setSort}
            options={SORT_OPTIONS}
          />
          <Button
            onClick={() => refresh()}
            disabled={loading}
            className="text-xs"
          >
            Refresh
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard
          label="Tracked Uploads"
          value={formatNumber(report?.rows.length ?? 0)}
          sub={`${report?.historyDaysTracked ?? 0} daily checkpoints`}
          loading={loading}
        />
        <StatCard
          label="Outliers (2x+)"
          value={formatNumber(outliersCount)}
          sub="vs channel+type median"
          accent={outliersCount > 0}
          loading={loading}
        />
        <StatCard
          label="Titles > 45 Chars"
          value={formatNumber(overTitleCount)}
          sub="one-line home feed limit"
          loading={loading}
        />
        <StatCard
          label="Unlist Candidates"
          value={formatNumber(report?.unlistCandidates.length ?? 0)}
          sub="< 50 views & > 28d old"
          loading={loading}
        />
      </div>

      {report && report.formatBreakdown.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {report.formatBreakdown.map((item) => (
            <div
              key={item.type}
              className="rounded-xl border border-surface-border bg-surface-card p-5 space-y-2"
            >
              <div className="flex items-baseline justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-widest text-text-secondary">
                  {FORMAT_LABELS[item.type]}
                </h3>
                <span className="text-xs font-mono text-text-muted">
                  {item.count} uploads
                </span>
              </div>
              <p className="text-2xl font-bold text-text-primary tabular-nums">
                {formatNumber(item.medianViews)}
                <span className="ml-1.5 text-xs font-normal text-text-muted">
                  median views
                </span>
              </p>
              <p className="text-xs text-text-muted font-mono">
                {formatNumber(item.totalViews)} total · median CTR{' '}
                {item.medianCtr !== null ? `${item.medianCtr}%` : '—'}
              </p>
            </div>
          ))}
        </div>
      )}

      {report &&
        (report.namedToolSplit?.length > 0 ||
          report.shortsLengthSplit?.length > 0) && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-surface-border bg-surface-card p-5 space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-widest text-text-secondary">
                  2027 Lever · Named Tool vs Generic
                </h3>
                <span className="text-[11px] font-mono text-text-muted">
                  Main long-form · target ≥{BENCHMARK_2027_NAMED_TOOL_MEDIAN}v
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {report.namedToolSplit.map((bucket, idx) => (
                  <div
                    key={bucket.label}
                    className={cn(
                      'rounded-lg border p-3.5 space-y-1',
                      idx === 0
                        ? 'border-green-500/25 bg-green-500/5'
                        : 'border-surface-border bg-surface-elevated/40',
                    )}
                  >
                    <p className="text-[11px] text-text-secondary">
                      {bucket.label}
                    </p>
                    <p className="text-2xl font-bold text-text-primary tabular-nums">
                      {formatNumber(bucket.medianViews)}
                      <span className="ml-1 text-xs font-normal text-text-muted">
                        med
                      </span>
                    </p>
                    <p className="text-[11px] font-mono text-text-muted">
                      {bucket.count} uploads · {formatNumber(bucket.totalViews)}{' '}
                      views
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-surface-border bg-surface-card p-5 space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-widest text-text-secondary">
                  2027 Lever · Shorts Length Test
                </h3>
                <span className="text-[11px] font-mono text-text-muted">
                  Main Shorts · Jan cap ≤35s
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                {report.shortsLengthSplit.map((bucket) => (
                  <div
                    key={bucket.bucket}
                    className={cn(
                      'rounded-lg border p-3 space-y-1',
                      bucket.bucket === 'under_35s'
                        ? 'border-green-500/25 bg-green-500/5'
                        : 'border-surface-border bg-surface-elevated/40',
                    )}
                  >
                    <p className="text-[11px] text-text-secondary">
                      {bucket.label}
                    </p>
                    <p className="text-xl font-bold text-text-primary tabular-nums">
                      {formatNumber(bucket.medianViews)}
                      <span className="ml-1 text-[10px] font-normal text-text-muted">
                        med
                      </span>
                    </p>
                    <p className="text-[10px] font-mono text-text-muted">
                      {bucket.count} Shorts
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

      {report && report.weeklyFunnel && report.weeklyFunnel.length > 0 && (
        <div className="rounded-xl border border-surface-border bg-surface-card overflow-hidden">
          <div className="border-b border-surface-border px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-widest text-text-secondary">
              Weekly Funnel Rollup (Last {report.weeklyFunnel.length} Weeks)
            </h3>
            <span className="text-[11px] text-text-muted">
              1 weekly test = Live + Edited Video + Shorts · benchmark ≥
              {BENCHMARK_2027_NAMED_TOOL_MEDIAN} long-form views
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-surface-border text-xs text-text-secondary">
                  <th className="px-4 py-3 text-left font-medium">Week</th>
                  <th className="px-4 py-3 text-left font-medium">
                    Anchor Test
                  </th>
                  <th className="px-4 py-3 text-right font-medium">Live</th>
                  <th className="px-4 py-3 text-right font-medium">Video</th>
                  <th className="px-4 py-3 text-right font-medium">Shorts</th>
                  <th className="px-4 py-3 text-right font-medium">Total</th>
                  <th className="px-4 py-3 text-right font-medium">
                    225+ Gate
                  </th>
                </tr>
              </thead>
              <tbody>
                {report.weeklyFunnel.map((wk) => (
                  <tr
                    key={wk.weekStart}
                    className="border-b border-surface-border/50 hover:bg-surface-elevated/40"
                  >
                    <td className="px-4 py-2.5 font-mono text-xs text-text-muted">
                      {wk.weekStart}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="truncate max-w-xs text-text-primary">
                          {wk.anchorTitle}
                        </span>
                        {wk.hasNamedTool ? (
                          <span className="rounded border border-green-500/30 bg-green-500/10 px-1.5 py-0.5 text-[10px] font-mono text-green-400 shrink-0">
                            tool
                          </span>
                        ) : (
                          <span className="rounded border border-surface-border bg-surface-elevated px-1.5 py-0.5 text-[10px] font-mono text-text-muted shrink-0">
                            generic
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-text-secondary">
                      {wk.liveCount > 0 ? formatNumber(wk.liveViews) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-text-secondary">
                      {wk.videoCount > 0 ? formatNumber(wk.videoViews) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-text-secondary">
                      {wk.shortsCount > 0
                        ? `${formatNumber(wk.shortsViews)} (${wk.shortsCount})`
                        : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-medium tabular-nums text-text-primary">
                      {formatNumber(wk.totalViews)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <span
                        className={cn(
                          'inline-block rounded-full border px-2 py-0.5 text-[10px] font-medium',
                          wk.meetsBenchmark
                            ? 'border-green-500/30 bg-green-500/10 text-green-400'
                            : 'border-accent-red/30 bg-accent-red/10 text-accent-red',
                        )}
                      >
                        {wk.meetsBenchmark ? 'Pass' : 'Below'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-surface-border bg-surface-card overflow-hidden">
        <div className="border-b border-surface-border px-5 py-3.5 flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-widest text-text-secondary">
            Cohort Scorecard ({rows.length})
          </h3>
          <span className="text-[11px] text-text-muted">
            Videos under 7 days old stay “Wait” to avoid age bias
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-surface-border text-xs text-text-secondary">
                <th className="px-4 py-3 text-left font-medium">Upload</th>
                <th className="px-4 py-3 text-right font-medium">Age</th>
                <th className="px-4 py-3 text-right font-medium">Views</th>
                <th className="px-4 py-3 text-right font-medium">7d Views</th>
                <th className="px-4 py-3 text-right font-medium">Ratio</th>
                <th className="px-4 py-3 text-right font-medium">CTR</th>
                <th className="px-4 py-3 text-right font-medium">Title len</th>
                <th className="px-4 py-3 text-right font-medium">Verdict</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 50).map((row) => {
                const verdict = VERDICT_META[row.verdict];
                return (
                  <tr
                    key={row.videoId}
                    className="border-b border-surface-border/50 hover:bg-surface-elevated/40"
                  >
                    <td className="px-4 py-3">
                      <a
                        href={`https://youtu.be/${row.videoId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="line-clamp-1 max-w-sm text-text-primary hover:text-accent-red"
                      >
                        {row.title}
                      </a>
                      <span className="text-[11px] text-text-muted font-mono">
                        {row.type} · {row.channel} ·{' '}
                        {row.publishedAt.slice(0, 10)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-text-muted">
                      {row.ageDays}d
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-text-secondary">
                      {formatNumber(row.views)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-text-secondary">
                      {row.views7d !== null ? formatNumber(row.views7d) : '—'}
                    </td>
                    <td
                      title={
                        row.peerRatio !== null
                          ? `${row.peerRatio}x median of ${row.peerCount} peers`
                          : 'Waiting for 7d age or >= 3 peers'
                      }
                      className="px-4 py-3 text-right tabular-nums text-text-secondary"
                    >
                      {row.peerRatio !== null ? `${row.peerRatio}x` : '—'}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-text-secondary">
                      {row.ctr !== null ? `${row.ctr}%` : '—'}
                    </td>
                    <td
                      className={cn(
                        'px-4 py-3 text-right tabular-nums font-mono text-xs',
                        row.titleOverLimit
                          ? 'text-accent-red'
                          : 'text-text-muted',
                      )}
                    >
                      {row.titleLength}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span
                        className={cn(
                          'inline-block rounded-full border px-2 py-0.5 text-[10px] font-medium',
                          verdict.badge,
                        )}
                      >
                        {verdict.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
              {!loading && rows.length === 0 && (
                <tr>
                  <td
                    colSpan={8}
                    className="py-12 text-center text-sm text-text-muted"
                  >
                    No synced channel stats yet. Run /api/cron/video-stats
                    first.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {report && report.unlistCandidates.length > 0 && (
        <div className="rounded-xl border border-surface-border bg-surface-card p-5 space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-widest text-text-secondary">
              Unlist Candidates ({report.unlistCandidates.length})
            </h3>
            <span className="text-xs text-text-muted">
              Read-only proposal: public uploads &lt; 50 views and &gt; 28 days
              old (never auto-unlisted)
            </span>
          </div>
          <ul className="divide-y divide-surface-border/60 text-sm">
            {report.unlistCandidates.slice(0, 20).map((item) => (
              <li
                key={item.videoId}
                className="flex items-center justify-between gap-4 py-2.5"
              >
                <a
                  href={`https://studio.youtube.com/video/${item.videoId}/edit`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-w-0 truncate text-text-primary hover:text-accent-red"
                >
                  {item.title}
                </a>
                <span className="shrink-0 font-mono text-xs text-text-muted">
                  {item.views} views · {item.ageDays}d · {item.type}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
