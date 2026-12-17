'use client';

import type { TrendItem, TrendSource } from '@shipshitshow/types';
import { Button } from '@shipshitshow/ui';
import { formatDistanceToNow } from 'date-fns';
import Image from 'next/image';
import Link from 'next/link';
import { CopyButton } from '@/components/CopyButton';
import {
  SERIES_TEMPLATES,
  type SeriesTemplateId,
  scoreTrendFor2027,
} from '@/lib/funnel-2027';
import { SourceLogo } from './SourceLogo';
import { TrendCard } from './TrendCard';

const SOURCE_ORDER: TrendSource[] = [
  'watchlist',
  'hackernews',
  'reddit',
  'github',
  'youtube',
  'x',
];
const SOURCE_LABELS: Record<TrendSource, string> = {
  github: 'GitHub',
  hackernews: 'Hacker News',
  reddit: 'Reddit',
  watchlist: 'Watchlist',
  x: 'X',
  youtube: 'YouTube',
};

interface DeepDivePanelProps {
  activeItem: TrendItem | null;
  activeSelected: boolean;
  addedIds: ReadonlySet<string>;
  adding: boolean;
  briefDraft?: string | null;
  briefLoading?: boolean;
  briefError?: string | null;
  onSaveBrief?: () => void;
  savingBrief?: boolean;
  items: TrendItem[];
  loading: boolean;
  query: string | null;
  onToggleActive: (item: TrendItem) => void;
  onAddToLivestream: (item: TrendItem) => void;
  onPromoteWithTemplate?: (
    item: TrendItem,
    templateId: SeriesTemplateId,
  ) => void;
}

export function DeepDivePanel({
  activeItem,
  activeSelected,
  addedIds,
  adding,
  briefDraft,
  briefLoading,
  briefError,
  onSaveBrief,
  savingBrief,
  items,
  loading,
  query,
  onToggleActive,
  onAddToLivestream,
  onPromoteWithTemplate,
}: DeepDivePanelProps) {
  if (loading) {
    return (
      <div className="space-y-3">
        <div className="text-xs text-text-muted font-mono mb-3">
          Searching for &ldquo;{query}&rdquo;...
        </div>
        {Array.from({ length: 6 }, (_, i) => (
          <div
            key={i}
            className="bg-surface-card border border-surface-border rounded-xl h-20 animate-pulse"
          />
        ))}
      </div>
    );
  }

  const grouped = new Map<TrendSource, TrendItem[]>();
  for (const item of items) {
    const list = grouped.get(item.source) || [];
    list.push(item);
    grouped.set(item.source, list);
  }

  return (
    <div className="space-y-6">
      {(briefLoading || briefDraft || briefError) && (
        <div className="rounded-xl border border-accent-red/30 bg-surface-card p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-widest text-text-secondary">
              Show Prep Brief
            </h3>
            {briefDraft && (
              <div className="flex items-center gap-2">
                <CopyButton text={briefDraft} />
                {onSaveBrief && (
                  <Button
                    type="button"
                    size="sm"
                    variant="accent"
                    disabled={savingBrief}
                    onClick={onSaveBrief}
                  >
                    {savingBrief ? 'Saving…' : 'Save to Show'}
                  </Button>
                )}
              </div>
            )}
          </div>
          {briefLoading ? (
            <p className="text-xs text-text-muted">
              Drafting show angles, hooks, and Shorts candidates…
            </p>
          ) : briefError ? (
            <p className="text-xs text-accent-red">{briefError}</p>
          ) : (
            <pre className="max-h-80 overflow-y-auto whitespace-pre-wrap break-words rounded-lg border border-surface-border bg-surface p-3 text-xs leading-relaxed text-text-secondary">
              {briefDraft}
            </pre>
          )}
        </div>
      )}

      {activeItem ? (
        <div className="bg-surface-card border border-surface-border rounded-xl overflow-hidden">
          <div className="flex items-center justify-between gap-3 p-4 border-b border-surface-border">
            <div className="min-w-0">
              <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                <SourceLogo source={activeItem.source} />
                {activeItem.subreddit && (
                  <span className="text-[10px] font-mono text-text-muted">
                    r/{activeItem.subreddit}
                  </span>
                )}
                <span className="text-[10px] text-text-muted">
                  {formatDistanceToNow(new Date(activeItem.timestamp), {
                    addSuffix: true,
                  })}
                </span>
              </div>
              <h3 className="text-sm font-semibold text-text-primary line-clamp-2">
                {activeItem.title}
              </h3>
            </div>
            <Button
              type="button"
              onClick={() => onToggleActive(activeItem)}
              size="sm"
              className={`shrink-0 rounded-md text-[10px] transition-colors ${
                activeSelected
                  ? 'bg-accent-red text-on-accent hover:bg-accent-red hover:text-on-accent'
                  : 'bg-accent-red/10 text-text-primary hover:bg-accent-red/20 hover:text-text-primary'
              }`}
            >
              {activeSelected ? 'Selected' : 'Select'}
            </Button>
          </div>

          {activeItem.thumbnail && (
            <div className="relative w-full aspect-video bg-surface-elevated">
              <Image
                src={activeItem.thumbnail}
                alt=""
                fill
                className="object-cover"
                unoptimized
              />
            </div>
          )}

          <div className="p-4 space-y-4">
            <div className="flex flex-wrap items-center gap-3 text-[10px] text-text-muted font-mono">
              <span>
                {activeItem.score.toLocaleString()}{' '}
                {activeItem.source === 'youtube' ||
                activeItem.source === 'watchlist'
                  ? 'views'
                  : activeItem.source === 'github'
                    ? 'stars'
                    : 'pts'}
              </span>
              {typeof activeItem.velocityPerHour === 'number' &&
                activeItem.velocityPerHour > 0 && (
                  <span>
                    {Math.round(activeItem.velocityPerHour).toLocaleString()}/hr
                  </span>
                )}
              <span>{activeItem.commentCount.toLocaleString()} comments</span>
              {typeof activeItem.showScore === 'number' && (
                <span>fit {activeItem.showScore}/100</span>
              )}
              {activeItem.author && <span>by {activeItem.author}</span>}
            </div>

            {activeItem.showReasons && activeItem.showReasons.length > 0 && (
              <div className="flex flex-wrap gap-1.5 text-[10px] font-mono">
                {activeItem.showReasons.map((reason) => (
                  <span
                    key={reason}
                    className="rounded border border-surface-border bg-surface-elevated px-2 py-0.5 text-text-secondary"
                  >
                    {reason}
                  </span>
                ))}
              </div>
            )}

            {activeItem.clusterSources &&
              activeItem.clusterSources.length >= 2 && (
                <p className="text-xs text-text-secondary">
                  Cross-platform convergence:{' '}
                  <span className="font-mono text-text-primary">
                    {activeItem.clusterSources
                      .map((s) => SOURCE_LABELS[s])
                      .join(' + ')}
                  </span>
                </p>
              )}

            {activeItem.coveredBy && (
              <div className="rounded-lg border border-surface-border bg-surface-elevated/50 px-3 py-2 text-xs text-text-secondary">
                Already covered on {activeItem.coveredBy.date}:{' '}
                <Link
                  href={activeItem.coveredBy.href}
                  className="text-text-primary underline hover:text-accent-red"
                >
                  {activeItem.coveredBy.title}
                </Link>
              </div>
            )}

            <div className="space-y-2">
              <h4 className="text-[10px] font-medium text-text-secondary uppercase tracking-widest">
                Preview
              </h4>
              <p className="text-sm text-text-secondary leading-relaxed whitespace-pre-line break-words">
                {activeItem.summary ||
                  'No inline preview for this source. Open the original content to read the full post.'}
              </p>
            </div>

            {onPromoteWithTemplate &&
              (() => {
                const score2027 = scoreTrendFor2027(activeItem);
                return (
                  <div className="rounded-lg border border-surface-border bg-surface-elevated/40 p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-widest text-text-secondary">
                        2027 Series Promotion
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-mono ${
                          score2027.tier === 'test_ready'
                            ? 'border-green-500/30 bg-green-500/10 text-green-400'
                            : score2027.tier === 'named_tool'
                              ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                              : 'border-surface-border bg-surface-elevated text-text-muted'
                        }`}
                      >
                        {score2027.reason}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {SERIES_TEMPLATES.map((tpl) => {
                        const isSuggested =
                          tpl.id === score2027.suggestedTemplateId;
                        return (
                          <Button
                            key={tpl.id}
                            type="button"
                            size="sm"
                            variant={isSuggested ? 'accent' : 'default'}
                            disabled={adding}
                            title={tpl.titlePattern}
                            className="h-auto justify-start px-2.5 py-1.5 text-left text-[11px]"
                            onClick={() =>
                              onPromoteWithTemplate(activeItem, tpl.id)
                            }
                          >
                            <span className="truncate">
                              {tpl.label}
                              {isSuggested ? ' ★' : ''}
                            </span>
                          </Button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

            <div className="flex flex-wrap items-center gap-2">
              <a
                href={activeItem.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[10px] font-medium px-2.5 py-1 rounded-md bg-surface-elevated border border-surface-border text-text-primary hover:border-accent-red/40 transition-colors"
              >
                Open Source
              </a>
              <Button
                type="button"
                onClick={() => onAddToLivestream(activeItem)}
                disabled={adding || addedIds.has(activeItem.id)}
                size="sm"
                className="rounded-md bg-accent-red/10 text-[10px] text-text-primary hover:bg-accent-red/20 hover:text-text-primary"
              >
                {addedIds.has(activeItem.id)
                  ? 'Added'
                  : adding
                    ? 'Adding...'
                    : '+ Livestream'}
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center h-full text-center py-24">
          <p className="text-sm text-text-muted">
            Choose a trend to preview it here
          </p>
          <p className="text-xs text-text-muted mt-1">
            {query
              ? 'Then add it to the livestream if it is worth keeping'
              : 'Select from the feed to read the story'}
          </p>
        </div>
      )}

      {query && items.length > 0 && (
        <div className="space-y-6">
          <div className="text-xs text-text-muted font-mono">
            Related content: &ldquo;{query}&rdquo; &mdash; {items.length}{' '}
            results
          </div>
          {SOURCE_ORDER.filter((s) => grouped.has(s)).map((source) => (
            <div key={source}>
              <h4 className="text-xs font-medium text-text-secondary uppercase tracking-widest mb-2">
                {SOURCE_LABELS[source]}
              </h4>
              <div className="space-y-2">
                {grouped.get(source)!.map((item) => (
                  <TrendCard
                    key={item.id}
                    item={item}
                    selected={false}
                    onToggle={() => {}}
                    compact
                    added={addedIds.has(item.id)}
                    adding={adding}
                    onAddToLivestream={onAddToLivestream}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {query && items.length === 0 && (
        <div className="flex flex-col items-center justify-center h-full text-center py-12">
          <p className="text-sm text-text-muted">
            No related results for &ldquo;{query}&rdquo;
          </p>
        </div>
      )}
    </div>
  );
}
