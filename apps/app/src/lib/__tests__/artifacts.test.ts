import { describe, expect, test } from 'bun:test';
import {
  CVE_INDEX,
  TIMELINE_EVENTS,
  TRACK_LABELS,
  TWEET_DECK,
} from '@/lib/artifacts/agent-security-2026-10';
import { ENCRYPTION_TWEET_DECK } from '@/lib/artifacts/encryption-2026-12';
import { MODEL_SHOWDOWN_TWEET_DECK } from '@/lib/artifacts/model-showdown-2026-11';
import {
  ARTIFACTS,
  getArtifact,
  getArtifactsForStream,
} from '@/lib/artifacts/registry';
import {
  REWIND_TIMELINE,
  REWIND_TWEET_DECK,
} from '@/lib/artifacts/rewind-2026-12';
import { STATUS_LABELS } from '@/lib/artifacts/timeline';
import { TIMELINE_DEAD_TWEET_DECK } from '@/lib/artifacts/timeline-dead-2026-11';
import { VIBE_EDITING_TWEET_DECK } from '@/lib/artifacts/vibe-editing-2026-11';

describe('artifacts registry', () => {
  test('slugs are unique and resolve to their entry', () => {
    const slugs = ARTIFACTS.map(({ slug }) => slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const artifact of ARTIFACTS) {
      expect(getArtifact(artifact.slug)).toBe(artifact);
      expect(artifact.updated).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
    expect(getArtifact('missing')).toBeUndefined();
  });

  test('attaches artifacts to livestream dates', () => {
    for (const artifact of ARTIFACTS) {
      for (const date of artifact.streams) {
        expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(getArtifactsForStream(date)).toContain(artifact);
      }
    }
    expect(getArtifactsForStream('2020-01-07')).toEqual([]);
  });

  test('has the timelines plus one tweet slideshow per story', () => {
    expect(ARTIFACTS.map(({ slug }) => slug).sort()).toEqual([
      'agent-security-timeline',
      'agent-security-tweets',
      'encryption-tweets',
      'model-showdown-tweets',
      'rewind-2026-timeline',
      'rewind-2026-tweets',
      'timeline-dead-tweets',
      'vibe-editing-tweets',
    ]);
  });
});

describe('agent security timeline', () => {
  test('events are in date order with unique ids', () => {
    const dates = TIMELINE_EVENTS.map(({ date }) => date);
    expect([...dates].sort()).toEqual(dates);
    const ids = TIMELINE_EVENTS.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test('every event has a known track, a known status and https sources', () => {
    for (const event of TIMELINE_EVENTS) {
      expect(Object.keys(TRACK_LABELS)).toContain(event.track);
      expect(Object.keys(STATUS_LABELS)).toContain(event.status);
      expect(event.sources.length).toBeGreaterThan(0);
      for (const source of event.sources) {
        expect(source.url.startsWith('https://')).toBe(true);
      }
    }
  });

  test('a confirmed event cites a vendor notice', () => {
    for (const event of TIMELINE_EVENTS.filter(
      ({ status }) => status === 'confirmed',
    )) {
      expect(event.sources.some(({ kind }) => kind === 'vendor')).toBe(true);
    }
  });

  test('CVE ids are well formed', () => {
    for (const cve of CVE_INDEX) {
      expect(cve.id).toMatch(/^CVE-\d{4}-\d{4,}$/);
    }
  });
});

describe('agent security tweet deck', () => {
  test('entries are unique X status links that match their id and handle', () => {
    const ids = TWEET_DECK.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const entry of TWEET_DECK) {
      expect(entry.id).toMatch(/^\d+$/);
      expect(entry.url).toBe(
        `https://x.com/${entry.handle}/status/${entry.id}`,
      );
      expect(entry.note.length).toBeGreaterThan(0);
    }
  });
});

describe('vibe editing tweet deck', () => {
  test('entries are unique X status links that match their id and handle', () => {
    const ids = VIBE_EDITING_TWEET_DECK.map(({ id }) => id);
    expect(ids.length).toBe(12);
    expect(new Set(ids).size).toBe(ids.length);
    for (const entry of VIBE_EDITING_TWEET_DECK) {
      expect(entry.id).toMatch(/^\d+$/);
      expect(entry.url).toBe(
        `https://x.com/${entry.handle}/status/${entry.id}`,
      );
      expect(entry.note.length).toBeGreaterThan(0);
    }
  });
});

describe('timeline dead tweet deck', () => {
  test('entries are unique X status links that match their id and handle', () => {
    const ids = TIMELINE_DEAD_TWEET_DECK.map(({ id }) => id);
    expect(ids.length).toBe(4);
    expect(new Set(ids).size).toBe(ids.length);
    for (const entry of TIMELINE_DEAD_TWEET_DECK) {
      expect(entry.id).toMatch(/^\d+$/);
      expect(entry.url).toBe(
        `https://x.com/${entry.handle}/status/${entry.id}`,
      );
      expect(entry.note.length).toBeGreaterThan(0);
    }
  });
});

describe('model showdown tweet deck', () => {
  test('entries are unique X status links that match their id and handle', () => {
    const ids = MODEL_SHOWDOWN_TWEET_DECK.map(({ id }) => id);
    expect(ids.length).toBe(6);
    expect(new Set(ids).size).toBe(ids.length);
    for (const entry of MODEL_SHOWDOWN_TWEET_DECK) {
      expect(entry.id).toMatch(/^\d+$/);
      expect(entry.url).toBe(
        `https://x.com/${entry.handle}/status/${entry.id}`,
      );
      expect(entry.note.length).toBeGreaterThan(0);
    }
  });
});

describe('encryption tweet deck', () => {
  test('opens with the NSA release on nsa.gov', () => {
    const [first] = ENCRYPTION_TWEET_DECK;
    expect(first.kind).toBe('link');
    expect(first.url).toStartWith('https://www.nsa.gov/');
  });

  test('tweets are unique X status links in posting order', () => {
    const tweets = ENCRYPTION_TWEET_DECK.filter(({ kind }) => kind !== 'link');
    const ids = tweets.map(({ id }) => id);
    expect(ids.length).toBe(7);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort((a, b) => (BigInt(a) < BigInt(b) ? -1 : 1))).toEqual(
      ids,
    );
    for (const entry of tweets) {
      expect(entry.id).toMatch(/^\d+$/);
      expect(entry.url).toBe(
        `https://x.com/${entry.handle}/status/${entry.id}`,
      );
    }
    for (const entry of ENCRYPTION_TWEET_DECK) {
      expect(entry.note.length).toBeGreaterThan(0);
    }
  });
});

describe('2026 rewind', () => {
  test('timeline events are dated, ordered, sourced and use known tracks', () => {
    const { events, tracks } = REWIND_TIMELINE;
    const dates = events.map(({ date }) => date);
    expect([...dates].sort()).toEqual(dates);
    const ids = events.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const event of events) {
      expect(Object.keys(tracks)).toContain(event.track);
      expect(Object.keys(STATUS_LABELS)).toContain(event.status);
      expect(event.sources.length).toBeGreaterThan(0);
      for (const source of event.sources) {
        expect(source.url.startsWith('https://')).toBe(true);
      }
      if (event.status === 'confirmed') {
        expect(event.sources.some(({ kind }) => kind === 'vendor')).toBe(true);
      }
    }
  });

  test('the timeline links to a registered slideshow', () => {
    expect(REWIND_TIMELINE.slideshowSlug).toBe('rewind-2026-tweets');
    expect(
      ARTIFACTS.some(({ slug }) => slug === REWIND_TIMELINE.slideshowSlug),
    ).toBe(true);
  });

  test('deck entries are unique, and X entries match their id and handle', () => {
    const ids = REWIND_TWEET_DECK.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const entry of REWIND_TWEET_DECK) {
      expect(entry.note.length).toBeGreaterThan(0);
      if (entry.kind === 'link') {
        expect(entry.url.startsWith('https://')).toBe(true);
        continue;
      }
      expect(entry.id).toMatch(/^\d+$/);
      expect(entry.url).toBe(
        `https://x.com/${entry.handle}/status/${entry.id}`,
      );
    }
  });
});
