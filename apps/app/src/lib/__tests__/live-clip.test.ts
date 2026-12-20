import { describe, expect, test } from 'bun:test';
import { connectObs, obsAuthentication } from '@/lib/live-clip/obs-client';
import { choose } from '@/lib/live-clip/produce';
import { createDraft, readRelease, waitForPost } from '@/lib/live-clip/publish';
import {
  clipCaptions,
  parseWhisperWords,
  postProblem,
  resolveSelection,
  splitSentences,
  type Word,
} from '@/lib/live-clip/selection';
import { createHandler } from '@/lib/live-clip/server';
import {
  LiveClipSession,
  REPLAY_SCENE,
  type SessionDeps,
} from '@/lib/live-clip/session';

const whisper = (rows: [string, number, number][]) => ({
  transcription: rows.map(([text, from, to]) => ({
    offsets: { from, to },
    text,
  })),
});

/** Ten lines of five words; each line lasts 5 s. */
const words: Word[] = Array.from({ length: 50 }, (_, i) => ({
  end: i + 0.9,
  start: i,
  text: i % 5 === 4 ? `w${i}.` : `w${i}`,
}));
const sentences = splitSentences(words);

describe('selection', () => {
  test('gives every caption word a positive, ordered interval', () => {
    const parsed = parseWhisperWords(
      whisper([
        ['[BLANK_AUDIO]', 0, 500],
        [' That', 1000, 1000],
        [' is', 1000, 1400],
        [' it.', 1300, 1600],
      ]),
    );
    expect(parsed.map((word) => word.text)).toEqual(['That', 'is', 'it.']);
    parsed.forEach((word, i) => {
      expect(word.end).toBeGreaterThan(word.start);
      if (i) expect(word.start).toBeGreaterThanOrEqual(parsed[i - 1].end);
    });
  });

  test('splits on punctuation and pauses', () => {
    expect(sentences).toHaveLength(10);
    expect(
      splitSentences([
        { end: 1, start: 0, text: 'one' },
        { end: 4, start: 3, text: 'two' },
      ]),
    ).toHaveLength(2);
  });

  test('turns line numbers into times without catching the next word', () => {
    const picked = resolveSelection(
      { first: 2, last: 5, post: ' A take. ', reason: 'r' },
      sentences,
      words,
      50,
    );
    expect(picked.post).toBe('A take.');
    expect(picked.start).toBeCloseTo(9.9);
    expect(picked.end).toBe(30);
    const captions = clipCaptions(words, picked);
    expect(captions).toHaveLength(20);
    expect(captions[0]).toEqual(['w10', 0.1, 1]);
  });

  test('refuses bad lines, lengths and posts', () => {
    const resolve =
      (first: number, last: number, post = 'ok') =>
      () =>
        resolveSelection(
          { first, last, post, reason: '' },
          sentences,
          words,
          50,
        );
    expect(resolve(4, 12)).toThrow('not in the transcript');
    expect(resolve(4, 2)).toThrow('not in the transcript');
    expect(resolve(4, 4)).toThrow('between');
    expect(resolve(0, 5, 'x'.repeat(281))).toThrow('281');
    expect(postProblem('😀'.repeat(280))).toBeNull();
  });

  test('tells the model what was wrong and asks once more', async () => {
    const prompts: string[] = [];
    const picked = await choose(sentences, words, 50, async (prompt) => {
      prompts.push(prompt);
      return { first: 0, last: prompts.length === 1 ? 99 : 5, post: 'ok' };
    });
    expect(picked.start).toBe(0);
    expect(prompts[1]).toContain('not in the transcript');
  });
});

function setup(overrides: Partial<SessionDeps> = {}) {
  const calls: string[] = [];
  const log =
    <T>(name: string, value: T) =>
    async () => {
      calls.push(name);
      return value;
    };
  const session = new LiveClipSession({
    chat: log('chat', true),
    draft: log('draft', 'release'),
    postingProblem: () => null,
    produce: async (replay) => ({
      end: 20,
      post: replay,
      reason: '',
      start: 0,
      video: '/v.mp4',
    }),
    publish: log('publish', undefined),
    setScene: async (scene) => {
      calls.push(`scene:${scene}`);
      await session.sceneChanged(scene);
    },
    stage: log('stage', undefined),
    upload: log('upload', 'asset'),
    waitForUrl: log('url', 'https://x.com/a/status/1'),
    ...overrides,
  });
  return { calls, session };
}

describe('session', () => {
  test('posts only after the clip was played and POST was pressed', async () => {
    const { calls, session } = setup();
    await session.sceneChanged('2 Camera');
    await session.addReplay('take', 'Show', 'a');
    await expect(session.post()).rejects.toThrow('Play the clip first');
    await session.toggleReplay();
    expect(calls).not.toContain('publish');
    await session.post();
    expect(session.clip?.phase).toBe('posted');
    expect(calls).toEqual([
      'upload',
      'stage',
      `scene:${REPLAY_SCENE}`,
      'draft',
      'publish',
      'url',
      'chat',
    ]);
    await expect(session.post()).rejects.toThrow('already posted');
    await session.toggleReplay();
    expect(session.scene).toBe('2 Camera');
  });

  test('two quick presses publish once', async () => {
    const { calls, session } = setup();
    await session.addReplay('take', 'Show', 'a');
    session.markReviewed('a');
    const first = session.post();
    await expect(session.post()).rejects.toThrow('already posted');
    await first;
    expect(calls.filter((call) => call === 'publish')).toHaveLength(1);
  });

  test('a new clip waits while another is on air, then needs its own review', async () => {
    const { session } = setup();
    await session.sceneChanged('2 Camera');
    await session.addReplay('one', 'Show', 'a');
    await session.toggleReplay();
    await session.addReplay('two', 'Show', 'b');
    expect(session.clip?.id).toBe('a');
    expect(session.waiting).toBe(true);
    await session.toggleReplay();
    expect(session.clip?.id).toBe('b');
    await expect(session.post('a')).rejects.toThrow('no longer');
    await expect(session.post()).rejects.toThrow('Play the clip first');
  });

  test('an unclear publish is never sent twice', async () => {
    const { calls, session } = setup({
      publish: async () => {
        calls.push('publish');
        throw new Error('timeout');
      },
    });
    await session.addReplay('take', 'Show', 'a');
    session.markReviewed('a');
    await session.post();
    expect(session.clip?.phase).toBe('unconfirmed');
    await expect(session.post()).rejects.toThrow('Check X first');
    expect(calls.filter((call) => call === 'publish')).toHaveLength(1);
  });

  test('a failed upload can be retried and a failed cut is reported', async () => {
    let fail = true;
    const { session } = setup({
      upload: async () => {
        if (fail) throw new Error('offline');
        return 'asset';
      },
    });
    await session.addReplay('take', 'Show', 'a');
    session.markReviewed('a');
    await session.post();
    expect(session.clip?.phase).toBe('failed');
    fail = false;
    await session.post();
    expect(session.clip?.phase).toBe('posted');

    const broken = setup({
      produce: async () => {
        throw new Error('No speech in the replay.');
      },
    }).session;
    await broken.addReplay('x', 'Show', 'a');
    expect(broken.message).toBe('No speech in the replay.');
    expect(broken.step).toBe('');
  });
});

describe('publish', () => {
  const account = { brandId: 'b', credentialId: 'c' };

  test('creates a draft and never asks to publish it', async () => {
    let sent: Record<string, unknown> = {};
    const id = await createDraft(
      account,
      { assetId: 'asset', key: 'k', text: 'take' },
      async (_name, args) => {
        sent = args;
        return { data: { id: 'r1' } };
      },
    );
    expect(id).toBe('r1');
    expect(sent.confirmed).toBeUndefined();
    expect(sent.release).toMatchObject({ status: 'draft' });
  });

  test('reads the X address and failures', async () => {
    const url = 'https://x.com/a/status/12';
    expect(
      await waitForPost(account, 'r1', async () => ({
        data: { status: 'published', targets: [{ url }] },
      })),
    ).toBe(url);
    expect(
      readRelease({ targets: [{ url: 'https://x.com/a' }] }).url,
    ).toBeUndefined();
    expect(readRelease({ status: 'failed' }).failed).toBe(true);
  });
});

test('the local server needs the token and a local host name', async () => {
  const { calls, session } = setup();
  await session.addReplay('take', 'Show', 'a');
  let saves = 0;
  const handle = createHandler({
    handle: () => '@show',
    obs: () => ({ buffer: true, connected: true }),
    port: 4477,
    postingProblem: () => null,
    saveReplay: async () => {
      saves++;
    },
    session,
    toggleBuffer: async () => undefined,
    token: 'secret',
  });
  const get = async (target: string, host = '127.0.0.1:4477') =>
    (
      await handle(
        new Request(`http://127.0.0.1:4477${target}`, { headers: { host } }),
      )
    ).status;
  expect(await get('/state')).toBe(404);
  expect(await get('/state?t=secret', 'evil.example:4477')).toBe(404);
  expect(await get('/state?t=secret')).toBe(200);
  expect(await get('/key/clip')).toBe(404);
  expect(saves).toBe(0);
  expect(await get('/key/clip?t=secret')).toBe(200);
  expect(saves).toBe(1);
  expect(await get('/key/reviewed?t=secret')).toBe(404);
  expect(await get('/key/post?t=secret')).toBe(409);
  expect(calls).not.toContain('publish');
});

test('signs in to OBS, sends requests and receives events', async () => {
  const seen: unknown[] = [];
  const server = Bun.serve({
    fetch: (request, self) =>
      self.upgrade(request) ? undefined : new Response('no'),
    hostname: '127.0.0.1',
    port: 0,
    websocket: {
      message(socket, raw) {
        const { d, op } = JSON.parse(String(raw));
        if (op === 1) {
          seen.push(d.authentication);
          socket.send(JSON.stringify({ d: {}, op: 2 }));
          return;
        }
        const ok = d.requestType === 'GetStreamStatus';
        socket.send(
          JSON.stringify({
            d: {
              requestId: d.requestId,
              requestStatus: { comment: 'nope', result: ok },
              requestType: d.requestType,
              responseData: { outputActive: true },
            },
            op: 7,
          }),
        );
        socket.send(
          JSON.stringify({
            d: { eventData: { a: 1 }, eventType: 'Saved' },
            op: 5,
          }),
        );
      },
      open(socket) {
        socket.send(
          JSON.stringify({
            d: { authentication: { challenge: 'c', salt: 's' } },
            op: 0,
          }),
        );
      },
    },
  });
  const events: string[] = [];
  const obs = await connectObs({
    onClose: () => undefined,
    onEvent: (type) => events.push(type),
    password: 'p',
    url: `ws://127.0.0.1:${server.port}`,
  });
  expect(seen).toEqual([obsAuthentication('p', 's', 'c')]);
  expect(
    await obs.request<{ outputActive: boolean }>('GetStreamStatus'),
  ).toEqual({ outputActive: true });
  await expect(obs.request('Nope')).rejects.toThrow('OBS refused Nope: nope');
  expect(events).toContain('Saved');
  obs.close();
  server.stop(true);
});
