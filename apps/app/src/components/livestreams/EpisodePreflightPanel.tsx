'use client';

import {
  Button,
  cn,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@shipshitshow/ui';
import { useState } from 'react';
import {
  defaultShortHooks,
  type EpisodeProductionState,
  type HostVerdict,
  PRODUCTION_GATES,
  type ProductionGateKey,
  type ProductionGateStatus,
} from '@/lib/episode-production';
import {
  evaluatePreflightReadiness,
  type PlannedShortHook,
  SERIES_TEMPLATES,
  type SeriesTemplateId,
  SHORTS_JAN_TEST_MAX_SECONDS,
} from '@/lib/funnel-2027';

const GATE_STATUSES: Array<{ label: string; value: ProductionGateStatus }> = [
  { label: 'Pending', value: 'pending' },
  { label: 'Ready', value: 'ready' },
  { label: 'Approved', value: 'approved' },
];

const GATE_BADGE: Record<ProductionGateStatus, string> = {
  approved: 'border-green-500/30 bg-green-500/10 text-green-400',
  pending: 'border-surface-border bg-surface-elevated text-text-muted',
  ready: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
};

function ensureVerdicts(
  saved: HostVerdict[],
  topicTitles: string[],
): HostVerdict[] {
  const bySegment = new Map(saved.map((v) => [v.segment, v]));
  const result: HostVerdict[] = [];
  for (const title of topicTitles) {
    result.push(
      bySegment.get(title) ?? { mitchell: '', segment: title, vincent: '' },
    );
    bySegment.delete(title);
  }
  for (const leftover of bySegment.values()) {
    result.push(leftover);
  }
  return result;
}

function ensureShortHooks(saved?: PlannedShortHook[]): PlannedShortHook[] {
  const defaults = defaultShortHooks();
  if (!saved || saved.length === 0) return defaults;
  const copy = saved.map((s) => ({ ...s }));
  while (copy.length < 3) {
    copy.push({ hook: '', targetSeconds: 30, toolName: '' });
  }
  return copy;
}

export function EpisodePreflightPanel({
  episodeTitle = '',
  initialState,
  isWritable,
  slug,
  topicTitles,
}: {
  episodeTitle?: string;
  initialState: EpisodeProductionState;
  isWritable: boolean;
  slug: string;
  topicTitles: string[];
}) {
  const [state, setState] = useState<EpisodeProductionState>(() => ({
    ...initialState,
    preflight: {
      ...initialState.preflight,
      nextEpisodeTease: initialState.preflight.nextEpisodeTease ?? '',
      proofAsset: initialState.preflight.proofAsset ?? '',
      seriesTemplate: initialState.preflight.seriesTemplate ?? '',
      shortHooks: ensureShortHooks(initialState.preflight.shortHooks),
      verdicts: ensureVerdicts(initialState.preflight.verdicts, topicTitles),
    },
  }));
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function savePatch(
    patch: Partial<Pick<EpisodeProductionState, 'gates' | 'preflight'>>,
  ) {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/livestreams/${encodeURIComponent(slug)}/production`,
        {
          body: JSON.stringify(patch),
          headers: { 'Content-Type': 'application/json' },
          method: 'PATCH',
        },
      );
      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        state?: EpisodeProductionState;
      };
      if (!res.ok || !body.state) {
        throw new Error(body.error ?? 'Could not save production state.');
      }
      setState({
        ...body.state,
        preflight: {
          ...body.state.preflight,
          nextEpisodeTease: body.state.preflight.nextEpisodeTease ?? '',
          proofAsset: body.state.preflight.proofAsset ?? '',
          seriesTemplate: body.state.preflight.seriesTemplate ?? '',
          shortHooks: ensureShortHooks(body.state.preflight.shortHooks),
          verdicts: ensureVerdicts(body.state.preflight.verdicts, topicTitles),
        },
      });
      setSavedAt(new Date().toLocaleTimeString());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  }

  function updateGate(key: ProductionGateKey, status: ProductionGateStatus) {
    const nextGates = { ...state.gates, [key]: status };
    setState((prev) => ({ ...prev, gates: nextGates }));
    void savePatch({ gates: nextGates });
  }

  function updateVerdict(
    index: number,
    host: 'vincent' | 'mitchell',
    value: string,
  ) {
    setState((prev) => ({
      ...prev,
      preflight: {
        ...prev.preflight,
        verdicts: prev.preflight.verdicts.map((v, i) =>
          i === index ? { ...v, [host]: value } : v,
        ),
      },
    }));
  }

  function updateShortHook(
    index: number,
    field: keyof PlannedShortHook,
    value: string | number,
  ) {
    setState((prev) => {
      const hooks = ensureShortHooks(prev.preflight.shortHooks);
      return {
        ...prev,
        preflight: {
          ...prev.preflight,
          shortHooks: hooks.map((item, i) =>
            i === index ? { ...item, [field]: value } : item,
          ),
        },
      };
    });
  }

  const readiness = evaluatePreflightReadiness({
    coldOpenHook: state.preflight.coldOpenHook,
    episodeTitle,
    nextEpisodeTease: state.preflight.nextEpisodeTease,
    proofAsset: state.preflight.proofAsset,
    shortHooks: state.preflight.shortHooks,
    titlePromise: state.preflight.titlePromise,
    verdicts: state.preflight.verdicts,
  });
  const shortHooks = ensureShortHooks(state.preflight.shortHooks);

  const approvedSignoffs = PRODUCTION_GATES.filter(
    (g) => g.signoff && state.gates[g.key] === 'approved',
  ).length;
  const totalSignoffs = PRODUCTION_GATES.filter((g) => g.signoff).length;

  return (
    <div className="space-y-8">
      <section className="rounded-xl border border-surface-border bg-surface-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-text-primary">
              2027 Pre-Flight Readiness
            </h2>
            <p className="text-xs text-text-muted">
              Lock the named tool, firsthand proof, host split, and 3 Short
              hooks (≤{SHORTS_JAN_TEST_MAX_SECONDS}s) before going live.
            </p>
          </div>
          <span
            className={cn(
              'rounded-full border px-2.5 py-1 text-xs font-mono',
              readiness.ready
                ? 'border-green-500/30 bg-green-500/10 text-green-400'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-300',
            )}
          >
            {readiness.passedCount}/{readiness.totalCount} ready
          </span>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {readiness.checks.map((check) => (
            <div
              key={check.id}
              className={cn(
                'rounded-lg border px-3 py-2 text-xs',
                check.passed
                  ? 'border-green-500/20 bg-green-500/5 text-text-primary'
                  : 'border-surface-border bg-surface-elevated/40 text-text-secondary',
              )}
            >
              <div className="flex items-center gap-2 font-medium">
                <span
                  aria-hidden="true"
                  className={cn(
                    'size-1.5 rounded-full shrink-0',
                    check.passed ? 'bg-green-400' : 'bg-accent-red',
                  )}
                />
                <span className="truncate">{check.label}</span>
              </div>
              <p className="mt-1 text-[11px] text-text-muted">{check.detail}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-surface-border bg-surface-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-text-primary">
              Pre-Flight Board
            </h2>
            <p className="text-xs text-text-muted">
              One title promise, one cold-open hook, and each host&apos;s
              one-line verdict before going live.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="accent"
            disabled={!isWritable || saving}
            onClick={() => void savePatch({ preflight: state.preflight })}
          >
            {saving ? 'Saving…' : 'Save pre-flight'}
          </Button>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <label className="space-y-1">
            <span className="text-[10px] uppercase tracking-widest text-text-muted">
              One-sentence title promise
            </span>
            <Input
              disabled={!isWritable}
              placeholder="What concrete business outcome does this show answer?"
              value={state.preflight.titlePromise}
              onChange={(e) =>
                setState((prev) => ({
                  ...prev,
                  preflight: {
                    ...prev.preflight,
                    titlePromise: e.target.value,
                  },
                }))
              }
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] uppercase tracking-widest text-text-muted">
              Cold-open first sentence (20 words max)
            </span>
            <Input
              disabled={!isWritable}
              placeholder="First sentence directly after the 30s countdown"
              value={state.preflight.coldOpenHook}
              onChange={(e) =>
                setState((prev) => ({
                  ...prev,
                  preflight: {
                    ...prev.preflight,
                    coldOpenHook: e.target.value,
                  },
                }))
              }
            />
          </label>
          <div className="space-y-1">
            <span className="text-[10px] uppercase tracking-widest text-text-muted">
              2027 Series Template
            </span>
            <Select
              disabled={!isWritable}
              value={state.preflight.seriesTemplate || 'none'}
              onValueChange={(value) =>
                setState((prev) => ({
                  ...prev,
                  preflight: {
                    ...prev.preflight,
                    seriesTemplate:
                      value === 'none' ? '' : (value as SeriesTemplateId),
                  },
                }))
              }
            >
              <SelectTrigger
                aria-label="2027 Series Template"
                className="h-9 text-xs"
              >
                <SelectValue placeholder="Choose repeatable format…" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No template selected</SelectItem>
                {SERIES_TEMPLATES.map((tpl) => (
                  <SelectItem key={tpl.id} value={tpl.id}>
                    {tpl.label} — {tpl.titlePattern}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <label className="space-y-1">
            <span className="text-[10px] uppercase tracking-widest text-text-muted">
              Firsthand proof (screen, bill, leads, or failure)
            </span>
            <Input
              disabled={!isWritable}
              placeholder="e.g. Stripe invoice screenshot, Grok Bot lead sheet, or live demo URL"
              value={state.preflight.proofAsset ?? ''}
              onChange={(e) =>
                setState((prev) => ({
                  ...prev,
                  preflight: {
                    ...prev.preflight,
                    proofAsset: e.target.value,
                  },
                }))
              }
            />
          </label>
          <label className="space-y-1 md:col-span-2">
            <span className="text-[10px] uppercase tracking-widest text-text-muted">
              Next-week tease (named at close to build returning viewers)
            </span>
            <Input
              disabled={!isWritable}
              placeholder="Next week we test [Tool] on [Business Job] — subscribe so you see the bill."
              value={state.preflight.nextEpisodeTease ?? ''}
              onChange={(e) =>
                setState((prev) => ({
                  ...prev,
                  preflight: {
                    ...prev.preflight,
                    nextEpisodeTease: e.target.value,
                  },
                }))
              }
            />
          </label>
        </div>

        <div className="space-y-2.5 pt-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-[10px] font-semibold uppercase tracking-widest text-text-muted">
              Planned Shorts Hooks (Jan test: 20–{SHORTS_JAN_TEST_MAX_SECONDS}s
              cap, tool name in first 2s)
            </h3>
          </div>
          <div className="space-y-2">
            {shortHooks.map((item, index) => {
              const overCap = item.targetSeconds > SHORTS_JAN_TEST_MAX_SECONDS;
              return (
                <div
                  key={index}
                  className="grid gap-2 rounded-lg border border-surface-border bg-surface-elevated/30 p-2.5 md:grid-cols-[1fr_140px_84px]"
                >
                  <Input
                    disabled={!isWritable}
                    placeholder={`Short #${index + 1} opening line (first 2s)…`}
                    value={item.hook}
                    onChange={(e) =>
                      updateShortHook(index, 'hook', e.target.value)
                    }
                  />
                  <Input
                    disabled={!isWritable}
                    placeholder="Named tool"
                    value={item.toolName}
                    onChange={(e) =>
                      updateShortHook(index, 'toolName', e.target.value)
                    }
                  />
                  <Input
                    type="number"
                    min={10}
                    max={90}
                    disabled={!isWritable}
                    aria-label={`Short ${index + 1} target seconds`}
                    className={cn(
                      'font-mono text-right',
                      overCap && 'border-accent-red text-accent-red',
                    )}
                    value={item.targetSeconds}
                    onChange={(e) =>
                      updateShortHook(
                        index,
                        'targetSeconds',
                        Number(e.target.value) || 30,
                      )
                    }
                  />
                </div>
              );
            })}
          </div>
        </div>

        {state.preflight.verdicts.length > 0 && (
          <div className="space-y-3 pt-2">
            <h3 className="text-[10px] font-semibold uppercase tracking-widest text-text-muted">
              Host Verdicts (disagreements = Shorts gold)
            </h3>
            {state.preflight.verdicts.map((entry, index) => {
              const bothFilled =
                entry.vincent.trim().length > 0 &&
                entry.mitchell.trim().length > 0;
              const differs =
                bothFilled &&
                entry.vincent.trim().toLowerCase() !==
                  entry.mitchell.trim().toLowerCase();
              return (
                <div
                  key={entry.segment}
                  className="rounded-lg border border-surface-border bg-surface-elevated/30 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-text-primary truncate">
                      {entry.segment}
                    </span>
                    {differs && (
                      <span className="rounded-full border border-accent-red/30 bg-accent-red/10 px-2 py-0.5 text-[10px] font-mono text-accent-red shrink-0">
                        Debate angle
                      </span>
                    )}
                  </div>
                  <div className="grid gap-2 md:grid-cols-2">
                    <Input
                      disabled={!isWritable}
                      placeholder="Vincent's 1-line verdict…"
                      value={entry.vincent}
                      onChange={(e) =>
                        updateVerdict(index, 'vincent', e.target.value)
                      }
                    />
                    <Input
                      disabled={!isWritable}
                      placeholder="Mitchell's 1-line verdict…"
                      value={entry.mitchell}
                      onChange={(e) =>
                        updateVerdict(index, 'mitchell', e.target.value)
                      }
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {error && <p className="text-xs text-accent-red">{error}</p>}
        {!error && savedAt && (
          <p className="text-[11px] text-text-muted">Saved at {savedAt}.</p>
        )}
      </section>

      <section className="rounded-xl border border-surface-border bg-surface-card p-5 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-text-primary">
              Weekly Pipeline Gates
            </h2>
            <p className="text-xs text-text-muted">
              {approvedSignoffs}/{totalSignoffs} Vincent sign-off gates approved
            </p>
          </div>
          {state.markers.length > 0 && (
            <span className="text-xs font-mono text-text-muted">
              {state.markers.length} live clip markers logged
            </span>
          )}
        </div>

        <div className="divide-y divide-surface-border/60">
          {PRODUCTION_GATES.map((gate) => {
            const status = state.gates[gate.key];
            return (
              <div
                key={gate.key}
                className="flex flex-wrap items-center justify-between gap-3 py-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={cn(
                      'rounded-full border px-2 py-0.5 text-[10px] font-medium capitalize',
                      GATE_BADGE[status],
                    )}
                  >
                    {status}
                  </span>
                  <span className="text-sm text-text-primary">
                    {gate.label}
                  </span>
                  {gate.signoff && (
                    <span className="text-[10px] font-mono text-text-muted">
                      sign-off
                    </span>
                  )}
                </div>
                <Select
                  disabled={!isWritable || saving}
                  value={status}
                  onValueChange={(value) =>
                    updateGate(gate.key, value as ProductionGateStatus)
                  }
                >
                  <SelectTrigger
                    aria-label={`${gate.label} status`}
                    className="h-8 w-32 text-xs"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {GATE_STATUSES.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
