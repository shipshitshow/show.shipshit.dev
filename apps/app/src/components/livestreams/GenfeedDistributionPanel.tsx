'use client';

import { Button, Textarea } from '@shipshitshow/ui';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { CopyButton } from '@/components/CopyButton';
import { FilterSelect } from '@/components/FilterSelect';
import { fetchJson } from '@/lib/fetch-json';
import type { GenfeedStageResult, GenfeedStatus } from '@/lib/genfeed/client';
import type {
  EpisodeReleasePack,
  ReleaseDraftItem,
  ReleaseSurface,
} from '@/lib/genfeed/release-pack';

const PLATFORM_LABELS: Record<ReleaseSurface, string> = {
  instagram: 'Instagram Reel',
  linkedin: 'LinkedIn',
  x: 'X',
};

type PlatformFilter = 'all' | ReleaseSurface;

const PLATFORM_OPTIONS: Array<{ label: string; value: PlatformFilter }> = [
  { label: 'All platforms', value: 'all' },
  { label: 'LinkedIn', value: 'linkedin' },
  { label: 'X', value: 'x' },
  { label: 'Instagram Reels', value: 'instagram' },
];

export function GenfeedDistributionPanel({
  pack,
}: {
  pack: EpisodeReleasePack;
}) {
  const [filter, setFilter] = useState<PlatformFilter>('all');
  const [draftTexts, setDraftTexts] = useState<Record<string, string>>(() =>
    Object.fromEntries(pack.items.map((item) => [item.id, item.text])),
  );
  const [selectedBrandId, setSelectedBrandId] = useState<string>('');
  const [stagingId, setStagingId] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, GenfeedStageResult>>(
    {},
  );
  const [errors, setErrors] = useState<Record<string, string>>({});

  const statusQuery = useQuery({
    queryFn: ({ signal }) =>
      fetchJson<GenfeedStatus>(
        '/api/genfeed/status',
        'Could not check Genfeed status',
        signal,
      ),
    queryKey: ['genfeed-status'],
  });

  const status = statusQuery.data;
  const brands = status?.brands ?? [];
  const activeBrand =
    brands.find((b) => b.id === selectedBrandId) ?? brands[0] ?? null;

  async function stageItem(
    item: ReleaseDraftItem,
    mode: 'draft' | 'scheduled_release',
  ) {
    if (!activeBrand) return;
    setStagingId(item.id);
    setErrors((prev) => ({ ...prev, [item.id]: '' }));

    const channel = activeBrand.channels.find(
      (c) =>
        c.ready &&
        (c.platform === item.platform ||
          (item.platform === 'x' && c.platform === 'twitter')),
    );

    try {
      const res = await fetch('/api/genfeed/stage', {
        body: JSON.stringify({
          brandId: activeBrand.id,
          content: draftTexts[item.id] ?? item.text,
          credentialId: channel?.credentialId,
          idempotencyKey: item.idempotencyKey,
          mode,
          platform: item.platform,
          scheduledAt:
            mode === 'scheduled_release' ? item.suggestedSlot : undefined,
          title: item.title,
        }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      });
      const body = (await res
        .json()
        .catch(() => ({}))) as GenfeedStageResult & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(body.error ?? `Staging failed (${res.status})`);
      }
      setResults((prev) => ({ ...prev, [item.id]: body }));
    } catch (e) {
      setErrors((prev) => ({
        ...prev,
        [item.id]: e instanceof Error ? e.message : 'Genfeed staging failed.',
      }));
    } finally {
      setStagingId(null);
    }
  }

  const visibleItems = pack.items.filter(
    (item) => filter === 'all' || item.platform === filter,
  );

  return (
    <section className="rounded-xl border border-surface-border bg-surface-card p-5 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-surface-border pb-4">
        <div>
          <h2 className="text-sm font-semibold text-text-primary">
            Genfeed Distribution Pack
          </h2>
          <p className="mt-0.5 text-xs text-text-muted">
            Campaign{' '}
            <code className="text-text-secondary">{pack.campaign}</code> ·
            AI-generated label off · Drafts &amp; approval-gated releases only
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <FilterSelect
            label="Platform"
            value={filter}
            onChange={setFilter}
            options={PLATFORM_OPTIONS}
          />
          {brands.length > 0 && activeBrand && (
            <FilterSelect
              label="Genfeed brand"
              value={activeBrand.id}
              onChange={setSelectedBrandId}
              options={brands.map((b) => ({
                label: `${b.name} (${b.channels.filter((c) => c.ready).length} ch)`,
                value: b.id,
              }))}
            />
          )}
        </div>
      </div>

      {status && !status.configured && (
        <div className="rounded-lg border border-dashed border-surface-border bg-surface-elevated/30 px-4 py-3 text-xs text-text-muted">
          <p className="font-medium text-text-primary">
            Genfeed API key not configured
          </p>
          <p className="mt-1">
            Set <code className="text-text-secondary">GENFEED_API_KEY</code>{' '}
            (created via{' '}
            <code className="text-text-secondary">
              genfeed login &amp;&amp; genfeed keys create -n &quot;show&quot;
              -p mcp
            </code>
            ) to stage drafts and approval-gated releases directly from here.
            Copy buttons below still work offline.
          </p>
        </div>
      )}

      {status?.error && (
        <p className="rounded-lg border border-accent-red/30 bg-accent-red/10 px-4 py-2.5 text-xs text-accent-red">
          {status.error}
        </p>
      )}

      <div className="space-y-4">
        {visibleItems.map((item) => {
          const text = draftTexts[item.id] ?? item.text;
          const result = results[item.id];
          const err = errors[item.id];
          const matchingChannel = activeBrand?.channels.find(
            (c) =>
              c.ready &&
              (c.platform === item.platform ||
                (item.platform === 'x' && c.platform === 'twitter')),
          );

          return (
            <article
              key={item.id}
              className="rounded-xl border border-surface-border bg-surface p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-surface-elevated px-2 py-0.5 font-mono text-[10px] uppercase text-text-primary">
                    {PLATFORM_LABELS[item.platform]}
                  </span>
                  <span className="text-xs font-medium text-text-primary">
                    {item.title}
                  </span>
                </div>
                <span className="font-mono text-[10px] text-text-muted">
                  Slot: {new Date(item.suggestedSlot).toLocaleString()}
                </span>
              </div>

              <Textarea
                rows={4}
                value={text}
                onChange={(e) =>
                  setDraftTexts((prev) => ({
                    ...prev,
                    [item.id]: e.target.value,
                  }))
                }
                className="text-xs leading-relaxed"
              />

              {item.firstComment && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-surface-border bg-surface-card px-3 py-2 text-xs">
                  <span className="min-w-0 truncate text-text-muted">
                    First {item.platform === 'x' ? 'reply' : 'comment'}:{' '}
                    <code className="text-text-secondary">
                      {item.firstComment}
                    </code>
                  </span>
                  <CopyButton text={item.firstComment} />
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <CopyButton text={text} />
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="default"
                    disabled={!activeBrand || stagingId === item.id}
                    onClick={() => void stageItem(item, 'draft')}
                  >
                    {stagingId === item.id
                      ? 'Staging…'
                      : 'Save Draft in Genfeed'}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="accent"
                    disabled={
                      !activeBrand || !matchingChannel || stagingId === item.id
                    }
                    title={
                      matchingChannel
                        ? `Queues for approval on ${matchingChannel.handle ?? matchingChannel.platform}`
                        : 'Connect this channel on the selected Genfeed brand first'
                    }
                    onClick={() => void stageItem(item, 'scheduled_release')}
                  >
                    Queue for Approval
                  </Button>
                </div>
              </div>

              {result && (
                <p className="text-xs text-green-400">
                  {result.pendingApproval
                    ? `Queued in Genfeed — pending approval (${result.approvalId ?? 'check Genfeed approvals'}). Nothing published yet.`
                    : `Saved as draft in Genfeed${result.id ? ` (${result.id})` : ''}.`}
                </p>
              )}
              {err && <p className="text-xs text-accent-red">{err}</p>}
            </article>
          );
        })}
      </div>
    </section>
  );
}
