'use client';

import { Button, Input } from '@shipshitshow/ui';
import { Flag, Pause, Play, RotateCcw, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { CopyButton } from '@/components/CopyButton';
import { FilterSelect } from '@/components/FilterSelect';
import {
  formatElapsed,
  type LiveMarker,
  type LiveMarkerKind,
  markersToTakesExport,
} from '@/lib/episode-production';

const MARKER_KINDS: Array<{ label: string; value: LiveMarkerKind }> = [
  { label: 'Short / Hot take', value: 'short' },
  { label: 'Quote', value: 'quote' },
  { label: 'Chapter break', value: 'chapter' },
  { label: 'Cut / Retake', value: 'cut' },
];

/**
 * Live on-air elapsed timer + 1-tap Clip/Take Marker bar.
 * Uses an event-driven interval ref (zero useEffect) so hosts can stamp exact
 * `HH:MM:SS` moments while streaming and export them straight to `takes/pick.py`.
 */
export function LiveCueBar({
  initialMarkers,
  isWritable,
  slug,
}: {
  initialMarkers: LiveMarker[];
  isWritable: boolean;
  slug: string;
}) {
  const [running, setRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [markers, setMarkers] = useState<LiveMarker[]>(initialMarkers);
  const [kind, setKind] = useState<LiveMarkerKind>('short');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const startedAtRef = useRef<number | null>(null);
  const baseSecondsRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  function stopTimer() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (startedAtRef.current !== null) {
      baseSecondsRef.current += Math.floor(
        (Date.now() - startedAtRef.current) / 1000,
      );
      startedAtRef.current = null;
      setElapsedSeconds(baseSecondsRef.current);
    }
    setRunning(false);
  }

  function startTimer() {
    if (timerRef.current) return;
    startedAtRef.current = Date.now();
    setRunning(true);
    timerRef.current = setInterval(() => {
      if (startedAtRef.current === null) return;
      setElapsedSeconds(
        baseSecondsRef.current +
          Math.floor((Date.now() - startedAtRef.current) / 1000),
      );
    }, 500);
  }

  function resetTimer() {
    stopTimer();
    baseSecondsRef.current = 0;
    setElapsedSeconds(0);
  }

  async function persistMarkers(next: LiveMarker[]) {
    setMarkers(next);
    if (!isWritable) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/livestreams/${encodeURIComponent(slug)}/production`,
        {
          body: JSON.stringify({ markers: next }),
          headers: { 'Content-Type': 'application/json' },
          method: 'PATCH',
        },
      );
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? 'Could not save marker.');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save marker.');
    } finally {
      setSaving(false);
    }
  }

  function addMarker() {
    const nowSeconds =
      startedAtRef.current !== null
        ? baseSecondsRef.current +
          Math.floor((Date.now() - startedAtRef.current) / 1000)
        : elapsedSeconds;
    const entry: LiveMarker = {
      createdAt: new Date().toISOString(),
      elapsedSeconds: nowSeconds,
      id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind,
      note: note.trim() || `${kind} at ${formatElapsed(nowSeconds)}`,
    };
    setNote('');
    void persistMarkers([...markers, entry]);
  }

  function removeMarker(id: string) {
    void persistMarkers(markers.filter((m) => m.id !== id));
  }

  const takesJson = JSON.stringify(markersToTakesExport(markers), null, 2);

  return (
    <section className="rounded-xl border border-surface-border bg-surface-card p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="font-mono text-lg font-semibold tabular-nums text-text-primary">
            {formatElapsed(elapsedSeconds)}
          </span>
          <Button
            type="button"
            size="sm"
            variant={running ? 'default' : 'accent'}
            onClick={() => (running ? stopTimer() : startTimer())}
          >
            {running ? (
              <>
                <Pause className="size-3.5" aria-hidden="true" />
                Pause
              </>
            ) : (
              <>
                <Play className="size-3.5" aria-hidden="true" />
                {elapsedSeconds > 0 ? 'Resume' : 'Start live clock'}
              </>
            )}
          </Button>
          {elapsedSeconds > 0 && (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label="Reset live clock"
              onClick={resetTimer}
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
            </Button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <FilterSelect
            label="Marker type"
            value={kind}
            onChange={setKind}
            options={MARKER_KINDS}
          />
          <Input
            className="h-8 w-48 text-xs"
            placeholder="Quick note (optional)…"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addMarker();
              }
            }}
          />
          <Button
            type="button"
            size="sm"
            variant="accent"
            disabled={saving}
            onClick={addMarker}
          >
            <Flag className="size-3.5" aria-hidden="true" />
            Mark take
          </Button>
        </div>
      </div>

      {error && <p className="text-xs text-accent-red">{error}</p>}

      {markers.length > 0 && (
        <details className="rounded-lg border border-surface-border bg-surface-elevated/30">
          <summary className="flex cursor-pointer items-center justify-between px-3 py-2 text-xs text-text-secondary">
            <span>
              {markers.length} live marker{markers.length === 1 ? '' : 's'} (for
              $clips / takes)
            </span>
            <CopyButton text={takesJson} />
          </summary>
          <ul className="divide-y divide-surface-border/60 border-t border-surface-border px-3">
            {markers.map((marker) => (
              <li
                key={marker.id}
                className="flex items-center justify-between gap-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-accent-red shrink-0">
                    {formatElapsed(marker.elapsedSeconds)}
                  </span>
                  <span className="rounded bg-surface-elevated px-1.5 py-0.5 font-mono text-[10px] uppercase text-text-muted shrink-0">
                    {marker.kind}
                  </span>
                  <span className="truncate text-text-primary">
                    {marker.note}
                  </span>
                </div>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={`Remove marker ${marker.note}`}
                  onClick={() => removeMarker(marker.id)}
                >
                  <Trash2
                    className="size-3.5 text-text-muted"
                    aria-hidden="true"
                  />
                </Button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
