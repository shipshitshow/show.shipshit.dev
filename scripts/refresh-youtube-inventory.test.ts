import { describe, expect, test } from 'bun:test';
import type { TranscriptIndex } from './lib/transcripts.ts';
import { linkSavedTranscripts } from './refresh-youtube-inventory.ts';

const index: TranscriptIndex = {
  version: 1,
  videos: {
    aaaaaaaaaaa: {
      date: '2026-12-08',
      lang: 'en',
      title: 'A Short',
      type: 'short',
    },
  },
};

const missing = (id: string) => ({
  cleanTranscriptPath: null as string | null,
  id,
  rawTranscriptPath: null as string | null,
  transcriptStatus: 'missing' as 'clean' | 'missing' | 'raw',
});

describe('linkSavedTranscripts', () => {
  test('links a missing item to its saved files', () => {
    const item = missing('aaaaaaaaaaa');
    expect(linkSavedTranscripts([item], index, () => true)).toBe(1);
    expect(item).toEqual({
      cleanTranscriptPath:
        'apps/app/data/transcripts/clean/2026-12-08-short-aaaaaaaaaaa.txt',
      id: 'aaaaaaaaaaa',
      rawTranscriptPath: 'apps/app/data/transcripts/shorts/aaaaaaaaaaa.en.vtt',
      transcriptStatus: 'clean' as const,
    });
  });

  test('leaves items without an index entry or a clean file as missing', () => {
    const unknown = missing('bbbbbbbbbbb');
    const noFile = missing('aaaaaaaaaaa');
    expect(linkSavedTranscripts([unknown], index, () => true)).toBe(0);
    expect(linkSavedTranscripts([noFile], index, () => false)).toBe(0);
    expect(unknown.transcriptStatus).toBe('missing');
    expect(noFile.cleanTranscriptPath).toBeNull();
  });

  test('keeps the existing link of a clean item', () => {
    const item = {
      ...missing('aaaaaaaaaaa'),
      cleanTranscriptPath: 'kept.txt',
      transcriptStatus: 'clean' as const,
    };
    expect(linkSavedTranscripts([item], index, () => true)).toBe(0);
    expect(item.cleanTranscriptPath).toBe('kept.txt');
  });
});
