'use client';

import {
  buildSelectedTrendsResearchPrompt,
  dedupeTrendItems,
  extractTrendKeywords,
  slugify,
  sortTrendItemsBy,
  type TrendSortMode,
} from '@shipshitshow/talking-points';
import type {
  TrendItem,
  TrendSource,
  TrendsResponse,
  TrendsSearchResponse,
} from '@shipshitshow/types';
import { Button } from '@shipshitshow/ui';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchJson } from '@/lib/fetch-json';
import {
  build2027SeriesTopicDraft,
  type SeriesTemplateId,
  scoreTrendFor2027,
} from '@/lib/funnel-2027';
import {
  describeTopicPersistResult,
  persistTrendTopics,
} from '@/lib/research-topics';
import { DeepDivePanel } from './DeepDivePanel';
import { TrendActionBar } from './TrendActionBar';
import { TrendCard } from './TrendCard';
import {
  type FilterValue,
  type Trend2027Lens,
  TrendFilters,
} from './TrendFilters';

function formatLocalDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function nextTuesdayDate(): string {
  const d = new Date();
  const delta = (2 - d.getDay() + 7) % 7;
  d.setDate(d.getDate() + delta);
  return formatLocalDate(d);
}

const PREVIEW_PANEL_ID = 'research-preview';

type AddFeedback =
  | { tone: 'error'; message: string; retryItems: TrendItem[] }
  | { tone: 'success'; message: string };

const SOURCE_STATUS_LABELS: Record<TrendSource, string> = {
  github: 'GitHub',
  hackernews: 'Hacker News',
  reddit: 'Reddit',
  watchlist: 'Watchlist',
  x: 'X',
  youtube: 'YouTube',
};

export function TrendsView() {
  const [forceRefreshToken, setForceRefreshToken] = useState(0);
  const trendsQuery = useQuery({
    queryFn: ({ signal }) =>
      fetchJson<TrendsResponse>(
        forceRefreshToken > 0 ? '/api/trends?refresh=1' : '/api/trends',
        'Failed to load trends',
        signal,
      ),
    queryKey: ['trends', forceRefreshToken],
  });
  const datesQuery = useQuery({
    queryFn: ({ signal }) =>
      fetchJson<{ dates: string[] }>(
        '/api/topics/dates',
        'Failed to load dates',
        signal,
      ),
    queryKey: ['trends', 'topic-dates'],
  });

  const today = formatLocalDate(new Date());
  const defaultNextDate = useMemo(() => {
    const upcoming = (datesQuery.data?.dates ?? [])
      .filter((d) => d >= today)
      .sort()[0];
    return upcoming ?? nextTuesdayDate();
  }, [datesQuery.data?.dates, today]);

  const [chosenTargetDate, setTargetDate] = useState<string | null>(null);
  const targetDate = chosenTargetDate ?? defaultNextDate;

  const targetDateOptions = useMemo(() => {
    const all = Array.from(
      new Set([
        defaultNextDate,
        nextTuesdayDate(),
        today,
        ...(datesQuery.data?.dates ?? []).slice(0, 6),
      ]),
    ).sort((a, b) => b.localeCompare(a));
    return all.map((d) => ({
      label: d === defaultNextDate ? `${d} (Next show)` : d,
      value: d,
    }));
  }, [datesQuery.data?.dates, defaultNextDate, today]);

  const items = useMemo(
    () => trendsQuery.data?.items ?? [],
    [trendsQuery.data],
  );
  const fetchedAt = trendsQuery.data?.fetchedAt ?? null;
  const sources = trendsQuery.data?.sources ?? null;
  const loading = trendsQuery.isFetching;
  const error = trendsQuery.error?.message ?? null;
  const [chosenItemId, setActiveItemId] = useState<string | null>(null);
  const activeItemId =
    chosenItemId && items.some((item) => item.id === chosenItemId)
      ? chosenItemId
      : (items[0]?.id ?? null);
  const [sourceFilter, setSourceFilter] = useState<FilterValue>('all');
  const [lensFilter, setLensFilter] = useState<Trend2027Lens>('all');
  const [sortMode, setSortMode] = useState<TrendSortMode>('recommended');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [deepDiveItems, setDeepDiveItems] = useState<TrendItem[]>([]);
  const [deepDiveQuery, setDeepDiveQuery] = useState<string | null>(null);
  const [deepDiveLoading, setDeepDiveLoading] = useState(false);
  const [manualXLoading, setManualXLoading] = useState(false);
  const [briefDraft, setBriefDraft] = useState<string | null>(null);
  const [briefLoading, setBriefLoading] = useState(false);
  const [briefError, setBriefError] = useState<string | null>(null);
  const [savingBrief, setSavingBrief] = useState(false);
  const [addingToLivestream, setAddingToLivestream] = useState(false);
  const [addedIds, setAddedIds] = useState<Set<string>>(new Set());
  const [addFeedback, setAddFeedback] = useState<AddFeedback | null>(null);
  const [page, setPage] = useState(0);
  const [mobilePane, setMobilePane] = useState<'feed' | 'preview'>('feed');
  const backButtonRef = useRef<HTMLButtonElement>(null);
  const [focusRequest, setFocusRequest] = useState<{
    pane: 'feed' | 'preview';
  } | null>(null);

  const filteredItems = useMemo(() => {
    const bySource =
      sourceFilter === 'all'
        ? items
        : items.filter((item) => item.source === sourceFilter);
    const byLens =
      lensFilter === 'all'
        ? bySource
        : bySource.filter((item) => {
            const tier = scoreTrendFor2027(item).tier;
            if (lensFilter === 'test_ready') return tier === 'test_ready';
            return tier === 'test_ready' || tier === 'named_tool';
          });
    return sortTrendItemsBy(byLens, sortMode);
  }, [items, lensFilter, sourceFilter, sortMode]);

  const PAGE_SIZE = 15;
  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
  const pagedItems = filteredItems.slice(
    page * PAGE_SIZE,
    (page + 1) * PAGE_SIZE,
  );

  // use-effect-audit: ignore moves DOM focus to the preview or feed item after the pane renders
  useEffect(() => {
    if (!focusRequest) return;
    if (focusRequest.pane === 'preview') {
      const backButton = backButtonRef.current;
      if (backButton && backButton.offsetParent !== null) backButton.focus();
    } else if (activeItemId) {
      document
        .querySelector<HTMLElement>(
          `[data-trend-preview="${CSS.escape(activeItemId)}"]`,
        )
        ?.focus();
    }
  }, [focusRequest]);

  const counts = useMemo(() => {
    const nextCounts: Record<FilterValue, number> = {
      all: items.length,
      github: 0,
      hackernews: 0,
      reddit: 0,
      watchlist: 0,
      x: 0,
      youtube: 0,
    };

    for (const item of items) {
      nextCounts[item.source]++;
    }

    return nextCounts;
  }, [items]);

  const lensCounts = useMemo(() => {
    const base =
      sourceFilter === 'all'
        ? items
        : items.filter((item) => item.source === sourceFilter);
    let namedTool = 0;
    let testReady = 0;
    for (const item of base) {
      const tier = scoreTrendFor2027(item).tier;
      if (tier === 'test_ready') {
        testReady++;
        namedTool++;
      } else if (tier === 'named_tool') {
        namedTool++;
      }
    }
    return {
      all: base.length,
      named_tool: namedTool,
      test_ready: testReady,
    };
  }, [items, sourceFilter]);

  const sourceSummary = useMemo(() => {
    if (!sources) return null;

    const failed: string[] = [];
    const unconfigured: string[] = [];
    for (const [source, status] of Object.entries(sources)) {
      const label = SOURCE_STATUS_LABELS[source as TrendSource];
      if (!label) continue;
      if (status === 'error') failed.push(label);
      else if (status === 'unconfigured') unconfigured.push(label);
    }

    const statusParts: string[] = [
      failed.length === 0 ? 'Sources live' : `${failed.join(', ')} failed`,
    ];

    if (unconfigured.length > 0) {
      statusParts.push(`${unconfigured.join(', ')} unconfigured`);
    }

    return statusParts.join(' · ');
  }, [sources]);

  const getSelectedItems = useCallback(
    () => items.filter((item) => selectedIds.has(item.id)),
    [items, selectedIds],
  );

  const getSelectedQuery = useCallback(() => {
    const selectedTitles = getSelectedItems().map((item) => item.title);
    return extractTrendKeywords(selectedTitles);
  }, [getSelectedItems]);

  function toggleSelection(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const activeItem = useMemo(
    () => items.find((item) => item.id === activeItemId) || null,
    [items, activeItemId],
  );

  function handlePreview(id: string) {
    setActiveItemId(id);
    setMobilePane('preview');
    setFocusRequest({ pane: 'preview' });
  }

  function handleBackToFeed() {
    setMobilePane('feed');
    setFocusRequest({ pane: 'feed' });
  }

  async function handleGoDeeper() {
    const query = getSelectedQuery();
    if (!query) return;
    setMobilePane('preview');
    setFocusRequest({ pane: 'preview' });

    const hasSameQuery = deepDiveQuery === query;
    setDeepDiveLoading(true);
    setDeepDiveQuery(query);

    try {
      const res = await fetch(
        `/api/trends/search?q=${encodeURIComponent(query)}`,
      );
      if (!res.ok) throw new Error('Search failed');
      const data: TrendsSearchResponse = await res.json();
      const mainIds = new Set(items.map((item) => item.id));
      const relatedItems = data.items.filter((item) => !mainIds.has(item.id));

      setDeepDiveItems((prev) => {
        const manualXItems = hasSameQuery
          ? prev.filter((item) => item.source === 'x')
          : [];
        return dedupeTrendItems([...relatedItems, ...manualXItems]);
      });
    } catch {
      setDeepDiveItems([]);
    } finally {
      setDeepDiveLoading(false);
    }
  }

  async function handleCheckX() {
    const query = getSelectedQuery();
    if (!query) return;
    setMobilePane('preview');
    setFocusRequest({ pane: 'preview' });

    const hasSameQuery = deepDiveQuery === query;
    setManualXLoading(true);
    setDeepDiveQuery(query);

    try {
      // Query X directly without burning HN/Reddit/YouTube quota.
      const res = await fetch(
        `/api/trends/search?q=${encodeURIComponent(query)}&source=x`,
      );
      if (!res.ok) throw new Error('X search failed');
      const data: TrendsSearchResponse = await res.json();
      const mainIds = new Set(items.map((item) => item.id));
      const xItems = data.items.filter((item) => !mainIds.has(item.id));

      setDeepDiveItems((prev) => {
        const baseItems = hasSameQuery
          ? prev.filter((item) => item.source !== 'x')
          : [];
        return dedupeTrendItems([...baseItems, ...xItems]);
      });
    } catch {
      setDeepDiveItems((prev) =>
        hasSameQuery ? prev.filter((item) => item.source !== 'x') : [],
      );
    } finally {
      setManualXLoading(false);
    }
  }

  async function handleDraftBrief() {
    const selected = getSelectedItems();
    if (selected.length === 0 || briefLoading) return;
    setMobilePane('preview');
    setFocusRequest({ pane: 'preview' });
    setBriefLoading(true);
    setBriefError(null);
    setBriefDraft(null);

    try {
      const prompt = [
        buildSelectedTrendsResearchPrompt(selected),
        '',
        'Format strictly for Ship Sh*t Show:',
        '- One founder question with a concrete business outcome (title <= 45 chars, Title Case)',
        '- Cold open first sentence (20 words max, no preamble)',
        '- Up to 3 segments with short bullet talking points only (no full sentences, no stage directions)',
        '- 3 to 5 standalone Shorts angles (45–90s hot takes, claim + evidence + opposing view)',
        '- One debatable question for Vincent and Mitchell',
      ].join('\n');

      const res = await fetch('/api/agent', {
        body: JSON.stringify({
          messages: [{ content: prompt, role: 'user' }],
          path: '/prep/sources',
        }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      });
      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        reply?: string;
      };
      if (!res.ok || !body.reply) {
        throw new Error(body.error ?? 'Could not draft brief.');
      }
      setBriefDraft(body.reply);
    } catch (e) {
      setBriefError(e instanceof Error ? e.message : 'Could not draft brief.');
    } finally {
      setBriefLoading(false);
    }
  }

  async function handleSaveBriefToShow() {
    if (!briefDraft || savingBrief) return;
    setSavingBrief(true);
    setAddFeedback(null);
    const selected = getSelectedItems();
    const title = selected[0]?.title ?? `Show brief (${targetDate})`;
    try {
      const res = await fetch('/api/topics', {
        body: JSON.stringify({
          content: briefDraft,
          date: targetDate,
          slug: slugify(`brief-${title}`),
          source: 'Trend Radar',
          title: `Brief: ${title}`,
        }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? `Save failed (${res.status})`);
      }
      setAddFeedback({
        message: `Saved show prep brief to ${targetDate} backlog.`,
        tone: 'success',
      });
    } catch (e) {
      setAddFeedback({
        message: e instanceof Error ? e.message : 'Could not save brief.',
        retryItems: [],
        tone: 'error',
      });
    } finally {
      setSavingBrief(false);
    }
  }

  async function addToLivestream(trendsToAdd: TrendItem[]) {
    const pending = trendsToAdd.filter((item) => !addedIds.has(item.id));
    if (pending.length === 0 || addingToLivestream) return;

    setAddingToLivestream(true);
    setAddFeedback(null);

    try {
      const result = await persistTrendTopics(pending, targetDate);
      setAddedIds((prev) => new Set([...prev, ...result.addedIds]));

      const errorMessage = describeTopicPersistResult(result);
      setAddFeedback(
        errorMessage
          ? {
              message: errorMessage,
              retryItems: result.failures.map((failure) => failure.item),
              tone: 'error',
            }
          : {
              message:
                pending.length === 1
                  ? `Added “${pending[0].title}” to the ${targetDate} show backlog.`
                  : `Added ${pending.length} topics to the ${targetDate} show backlog.`,
              tone: 'success',
            },
      );
    } finally {
      setAddingToLivestream(false);
    }
  }

  function handleAddSelectedToLivestream() {
    addToLivestream(getSelectedItems());
  }

  function handleAddSingleToLivestream(item: TrendItem) {
    addToLivestream([item]);
  }

  async function handlePromoteWithTemplate(
    item: TrendItem,
    templateId: SeriesTemplateId,
  ) {
    if (addingToLivestream) return;
    setAddingToLivestream(true);
    setAddFeedback(null);
    const draft = build2027SeriesTopicDraft(templateId, item);
    try {
      const res = await fetch('/api/topics', {
        body: JSON.stringify({
          content: draft.body,
          date: targetDate,
          slug: slugify(draft.title),
          source: draft.source,
          title: draft.title,
        }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? `Save failed (${res.status})`);
      }
      setAddedIds((prev) => new Set([...prev, item.id]));
      setAddFeedback({
        message: `Promoted “${draft.title}” to the ${targetDate} show backlog.`,
        tone: 'success',
      });
    } catch (e) {
      setAddFeedback({
        message:
          e instanceof Error ? e.message : 'Could not promote with template.',
        retryItems: [],
        tone: 'error',
      });
    } finally {
      setAddingToLivestream(false);
    }
  }

  function handleRefresh() {
    setSelectedIds(new Set());
    setActiveItemId(null);
    setDeepDiveItems([]);
    setDeepDiveQuery(null);
    setManualXLoading(false);
    setBriefDraft(null);
    setBriefError(null);
    setMobilePane('feed');
    setForceRefreshToken((n) => n + 1);
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-4">
        <div className="text-accent-red text-4xl">!</div>
        <p className="text-text-secondary text-sm">{error}</p>
        <Button
          onClick={handleRefresh}
          className="text-xs hover:border-accent-red"
        >
          Retry
        </Button>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 overflow-hidden p-3 sm:p-4">
      {addFeedback && (
        <div
          role={addFeedback.tone === 'error' ? 'alert' : 'status'}
          className={`flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border px-3 py-2 text-xs ${
            addFeedback.tone === 'error'
              ? 'border-accent-red/30 bg-accent-red/5 text-text-primary'
              : 'border-surface-border bg-surface-card text-text-secondary'
          }`}
        >
          <p className="min-w-0 flex-1 break-words">{addFeedback.message}</p>
          <div className="flex shrink-0 items-center gap-2">
            {addFeedback.tone === 'error' &&
              addFeedback.retryItems.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="danger"
                  disabled={addingToLivestream}
                  onClick={() => addToLivestream(addFeedback.retryItems)}
                >
                  {addingToLivestream ? 'Retrying...' : 'Retry'}
                </Button>
              )}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setAddFeedback(null)}
            >
              Dismiss
            </Button>
          </div>
        </div>
      )}

      <div className="flex min-h-0 flex-1 gap-6 overflow-hidden">
        <div
          className={`${mobilePane === 'preview' ? 'hidden' : 'flex'} h-full min-h-0 w-full min-w-0 flex-col overflow-hidden lg:flex lg:w-3/5`}
        >
          <div className="mb-4 flex shrink-0 flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <TrendFilters
                active={sourceFilter}
                onChange={(value) => {
                  setSourceFilter(value);
                  setPage(0);
                }}
                counts={counts}
                lens={lensFilter}
                lensCounts={lensCounts}
                onLensChange={(value) => {
                  setLensFilter(value);
                  setPage(0);
                }}
                sort={sortMode}
                onSortChange={(value) => {
                  setSortMode(value);
                  setPage(0);
                }}
              />
              {(fetchedAt || sourceSummary) && (
                <p className="text-[10px] text-text-muted mt-2">
                  {fetchedAt
                    ? `Updated ${new Date(fetchedAt).toLocaleTimeString()}`
                    : 'Not fetched yet'}
                  {sourceSummary ? ` · ${sourceSummary}` : ''}
                </p>
              )}
            </div>
            <Button
              onClick={handleRefresh}
              className="text-xs text-text-secondary hover:text-text-primary shrink-0"
            >
              Refresh
            </Button>
          </div>

          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-2 pb-4">
            {loading
              ? Array.from({ length: 8 }, (_, index) => (
                  <div
                    key={index}
                    className="bg-surface-card border border-surface-border rounded-xl h-24 animate-pulse"
                  />
                ))
              : pagedItems.map((item) => (
                  <TrendCard
                    key={item.id}
                    item={item}
                    selected={selectedIds.has(item.id)}
                    onToggle={toggleSelection}
                    onPreview={handlePreview}
                    previewControls={PREVIEW_PANEL_ID}
                    previewed={activeItemId === item.id}
                  />
                ))}
          </div>

          {totalPages > 1 && (
            <div className="flex shrink-0 items-center justify-between border-t border-surface-border px-1 py-2">
              <Button
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={page === 0}
                className="text-xs text-text-secondary disabled:opacity-30"
              >
                Previous
              </Button>
              <span className="text-[11px] text-text-muted">
                {page + 1} / {totalPages}
              </span>
              <Button
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                disabled={page >= totalPages - 1}
                className="text-xs text-text-secondary disabled:opacity-30"
              >
                Next
              </Button>
            </div>
          )}

          <TrendActionBar
            selectedCount={selectedIds.size}
            targetDate={targetDate}
            targetDateOptions={targetDateOptions}
            onTargetDateChange={setTargetDate}
            onGoDeeper={handleGoDeeper}
            onCheckX={handleCheckX}
            onDraftBrief={handleDraftBrief}
            onAddToLivestream={handleAddSelectedToLivestream}
            deepDiveLoading={deepDiveLoading}
            manualXLoading={manualXLoading}
            briefLoading={briefLoading}
            addingToLivestream={addingToLivestream}
          />
        </div>

        <section
          id={PREVIEW_PANEL_ID}
          aria-label="Trend preview"
          className={`${mobilePane === 'feed' ? 'hidden' : 'block'} h-full min-h-0 w-full min-w-0 overflow-y-auto lg:block lg:w-2/5 lg:border-l lg:border-surface-border lg:pl-6`}
        >
          <Button
            ref={backButtonRef}
            type="button"
            onClick={handleBackToFeed}
            className="mb-3 text-xs lg:hidden"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            Back to feed
          </Button>
          <DeepDivePanel
            activeItem={activeItem}
            activeSelected={!!activeItem && selectedIds.has(activeItem.id)}
            addedIds={addedIds}
            adding={addingToLivestream}
            briefDraft={briefDraft}
            briefError={briefError}
            briefLoading={briefLoading}
            onSaveBrief={handleSaveBriefToShow}
            savingBrief={savingBrief}
            items={deepDiveItems}
            loading={deepDiveLoading}
            query={deepDiveQuery}
            onToggleActive={(item) => toggleSelection(item.id)}
            onAddToLivestream={handleAddSingleToLivestream}
            onPromoteWithTemplate={handlePromoteWithTemplate}
          />
        </section>
      </div>
    </div>
  );
}
