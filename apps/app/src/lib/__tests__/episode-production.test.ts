import { describe, expect, test } from 'bun:test';
import {
  emptyProductionState,
  formatElapsed,
  markersToTakesExport,
  mergeProductionState,
} from '@/lib/episode-production';
import {
  buildClipFromWordIds,
  clipsToShortsExport,
  type EditWord,
} from '@/lib/transcript-edit';

describe('episode-production', () => {
  test('merges gates, preflight verdicts, and sorted live markers', () => {
    const base = emptyProductionState('2026-12-08');
    const updated = mergeProductionState(
      base,
      {
        gates: {
          ...base.gates,
          board: 'approved',
          recap: 'ready',
        },
        markers: [
          {
            createdAt: '2026-12-08T17:20:00Z',
            elapsedSeconds: 1200,
            id: 'm2',
            kind: 'short',
            note: 'Hot take on encryption',
          },
          {
            createdAt: '2026-12-08T17:05:00Z',
            elapsedSeconds: 300,
            id: 'm1',
            kind: 'quote',
            note: 'Opening claim',
          },
        ],
        preflight: {
          coldOpenHook: 'AI just cracked the weakest link in TLS.',
          titlePromise: 'Show founders what breaks first in production.',
          verdicts: [
            {
              mitchell: 'Overblown hype.',
              segment: 'Encryption',
              vincent: 'Real risk in 18 months.',
            },
          ],
        },
      },
      '2026-12-08T17:30:00Z',
    );

    expect(updated.gates.board).toBe('approved');
    expect(updated.gates.recap).toBe('ready');
    expect(updated.markers.map((m) => m.id)).toEqual(['m1', 'm2']);
    expect(formatElapsed(3665)).toBe('1:01:05');

    const takes = markersToTakesExport(updated.markers);
    expect(takes[1].startSeconds).toBe(1190);
    expect(takes[1].endSeconds).toBe(1255);
  });
});

describe('transcript Short clip picker', () => {
  test('builds a clip span excluding cut words and exports short.json segs', () => {
    const words: EditWord[] = [
      { flag: '', idx: 0, spk: 0, t0: 10.0, t1: 10.5, text: 'Stop', turn: 0 },
      { flag: 'F', idx: 1, spk: 0, t0: 10.5, t1: 11.0, text: 'uh', turn: 0 },
      {
        flag: '',
        idx: 2,
        spk: 0,
        t0: 11.0,
        t1: 62.5,
        text: 'shipping',
        turn: 0,
      },
    ];
    const clip = buildClipFromWordIds(
      words,
      [0, 1, 2],
      new Set([1]),
      'Stop Shipping Slop',
    );
    expect(clip).not.toBeNull();
    expect(clip?.durationSeconds).toBe(52.5);
    expect(clip?.text).toBe('Stop shipping');

    const exported = clipsToShortsExport(clip ? [clip] : []);
    expect(exported).toEqual([
      {
        durationSeconds: 52.5,
        index: 1,
        segs: [[10, 62.5]],
        title: 'Stop Shipping Slop',
      },
    ]);
  });
});
