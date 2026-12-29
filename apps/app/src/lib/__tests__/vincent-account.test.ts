import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  mock,
  spyOn,
  test,
} from 'bun:test';
import fs from 'node:fs';
import { kv } from '@vercel/kv';
import { NextRequest } from 'next/server';
import { GET as oauthCallback } from '@/app/api/auth/youtube/callback/route';
import { GET as oauthStart } from '@/app/api/auth/youtube/start/route';
import { GET as oauthStatus } from '@/app/api/auth/youtube/status/route';
import { POST as showReply } from '@/app/api/comments/reply/route';
import { GET as showComments } from '@/app/api/comments/route';
import { GET as reachCron } from '@/app/api/cron/vincent-reach/route';
import { GET as showReport } from '@/app/api/report/route';
import {
  POST as draft,
  GET as draftCapability,
} from '@/app/api/vincent/comments/draft/route';
import { POST as reply } from '@/app/api/vincent/comments/reply/route';
import { GET as comments } from '@/app/api/vincent/comments/route';
import { GET as report } from '@/app/api/vincent/report/route';
import { producerSession } from '@/lib/producer-session';
import { fetchPublishDates } from '@/lib/thumbnail-publish-dates';
import { readVideoReach } from '@/lib/video-reach-store';
import { loadVincentUploads } from '@/lib/vincent-uploads';
import { VINCENT_CHANNEL_ID } from '@/lib/youtube/channels';
import {
  createOAuthState,
  OAUTH_STATE_COOKIE,
} from '@/lib/youtube/oauth-state';
import { syncVideoReach } from '@/lib/youtube/reach-sync';
import { REACH_REPORT_TYPE } from '@/lib/youtube/reporting';
import { getChannelConfigs, getYouTubeAuthStatus } from '@/lib/youtube/token';
import { syncVideoStats } from '@/lib/youtube/video-stats-sync';
import { type FakeRedisHarness, installFakeRedis } from './fake-redis';

const ENV = {
  CRON_SECRET: 'cron',
  OAUTH_STATE_SECRET: 'test-only-signing-secret',
  PRODUCER_CLERK_USER_IDS: 'user_vincent,user_host',
  VINCENT_CLERK_USER_IDS: 'user_vincent',
  YOUTUBE_CHANNEL_ID_CLIPS: 'UCclips',
  YOUTUBE_CHANNEL_ID_MAIN: 'UCmain',
  YOUTUBE_CLIENT_ID: 'id',
  YOUTUBE_CLIENT_SECRET: 'secret',
  YOUTUBE_REFRESH_TOKEN_CLIPS: 'refresh-clips',
  YOUTUBE_REFRESH_TOKEN_MAIN: 'refresh-main',
} as const;
const KV_KEY = 'youtube:refresh_token:vincent';

let previous: Array<readonly [string, string | undefined]>;
let harness: FakeRedisHarness;
let session: ReturnType<typeof spyOn<typeof producerSession, 'getUserId'>>;
let spies: Array<{ mockRestore: () => void }>;
/** What the fake Upstash behind `@vercel/kv` holds. */
let kvStore: Map<string, unknown>;
/** Every Google call as "<access token> <url>". */
let google: string[];
/** The channel Google says the freshly signed-in user picked. */
let signedInChannel: string;
const realFetch = globalThis.fetch;

const CSV = [
  'date,channel_id,video_id,video_thumbnail_impressions,video_thumbnail_impressions_ctr',
  '20261105,UC,vid1,1000,0.05',
].join('\n');

function runKv([command, key, value]: string[]) {
  const name = command.toLowerCase();
  if (name === 'get') {
    // The client asks for base64 strings and decodes them.
    const value = kvStore.get(key);
    return { result: value === undefined ? null : btoa(String(value)) };
  }
  if (name === 'set') kvStore.set(key, value);
  if (name === 'del') kvStore.delete(key);
  return { result: 'OK' };
}

function answerGoogle(url: string, token: string): Response {
  if (url.includes('/jobs?') || url.endsWith('/jobs'))
    return Response.json({
      jobs: [{ id: 'job1', reportTypeId: REACH_REPORT_TYPE }],
    });
  if (url.includes('/reports?') && url.includes('/jobs/'))
    return Response.json({
      reports: [
        {
          createTime: '2026-11-06T00:00:00Z',
          downloadUrl: 'https://youtubereporting.googleapis.com/download',
          id: 'r1',
        },
      ],
    });
  if (url.endsWith('/download')) return new Response(CSV);
  if (url.includes('/channels?part=id'))
    return Response.json({ items: [{ id: signedInChannel }] });
  if (url.includes('/channels?'))
    return Response.json({
      items: [
        { contentDetails: { relatedPlaylists: { uploads: `UU${token}` } } },
      ],
    });
  if (url.includes('/playlistItems?'))
    return Response.json({
      items: [{ contentDetails: { videoId: `video-${token}` } }],
    });
  if (url.includes('/videos?'))
    return Response.json({
      items: [
        {
          contentDetails: { duration: 'PT5M' },
          id: `video-${token}`,
          snippet: { publishedAt: '2026-12-01T00:00:00Z', title: token },
          statistics: { viewCount: '7' },
          status: { privacyStatus: 'private' },
        },
      ],
    });
  return Response.json({ items: [], rows: [] });
}

beforeEach(() => {
  previous = Object.keys(ENV).map((key) => [key, process.env[key]] as const);
  Object.assign(process.env, ENV);
  harness = installFakeRedis();
  kvStore = new Map([[KV_KEY, 'refresh-vincent']]);
  google = [];
  signedInChannel = VINCENT_CHANNEL_ID;
  session = spyOn(producerSession, 'getUserId').mockResolvedValue(
    'user_vincent',
  );
  // Token file and response cache on disk: neither read nor written here.
  const exists = fs.existsSync;
  spies = [
    spyOn(fs, 'writeFileSync').mockImplementation(() => {}),
    spyOn(fs, 'existsSync').mockImplementation((path) =>
      /youtube-tokens\.json$|cache\/youtube\//.test(String(path))
        ? false
        : exists(path),
    ),
  ];
  globalThis.fetch = mock(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.startsWith('https://fake.upstash.test')) {
        const body = JSON.parse(String(init?.body));
        return Response.json(
          Array.isArray(body[0]) ? body.map(runKv) : runKv(body),
        );
      }
      if (url.includes('oauth2.googleapis.com')) {
        const form = new URLSearchParams(String(init?.body));
        const refresh = form.get('refresh_token');
        google.push(`oauth ${refresh ?? form.get('grant_type')}`);
        return Response.json({
          access_token: refresh?.replace('refresh-', '') ?? 'signed-in',
          expires_in: 3600,
          refresh_token: 'new-refresh',
        });
      }
      const token = (
        new Headers(init?.headers).get('authorization') ?? ''
      ).replace('Bearer ', '');
      google.push(`${token} ${url}`);
      return answerGoogle(url, token);
    },
  ) as unknown as typeof fetch;
});

afterEach(() => {
  session.mockRestore();
  for (const spy of spies) spy.mockRestore();
  globalThis.fetch = realFetch;
  harness.restore();
  for (const [key, value] of previous) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

// `@vercel/kv` keeps its first client for the whole run. Left alone, it makes
// every later file retry the fake host for seconds instead of failing at once.
afterAll(() => {
  const { client } = kv as unknown as {
    client: { request: () => Promise<never> };
  };
  client.request = () => Promise.reject(new Error('No Redis in tests'));
});

function request(path: string, body?: unknown) {
  return new NextRequest(`https://show.test/api/${path}`, {
    ...(body === undefined
      ? {}
      : { body: JSON.stringify(body), method: 'POST' }),
  });
}

function callback(channel: string) {
  const { nonce, state } = createOAuthState({ channel, next: '/next' });
  const req = request(
    `auth/youtube/callback?code=code&state=${encodeURIComponent(state)}`,
  );
  req.cookies.set(OAUTH_STATE_COOKIE, nonce);
  return oauthCallback(req);
}

const touchedVincent = () =>
  google.filter(
    (call) => call.includes('vincent') || call.includes(VINCENT_CHANNEL_ID),
  );

const PERSONAL_ROUTES = [
  ['report', () => report(request('vincent/report'))],
  ['comments', () => comments(request('vincent/comments'))],
  ['reply', () => reply(request('vincent/comments/reply', {}))],
  ['draft capability', () => draftCapability()],
  ['draft', () => draft(request('vincent/comments/draft', {}))],
  [
    'OAuth start',
    () => oauthStart(request('auth/youtube/start?channel=vincent')),
  ],
  ['OAuth callback', () => callback('vincent')],
  [
    'OAuth status',
    () => oauthStatus(request('auth/youtube/status?channel=vincent')),
  ],
] as const;

describe('only the owner gets into the personal account', () => {
  for (const [name, call] of PERSONAL_ROUTES) {
    test(`${name}: a show producer who is not the owner is refused`, async () => {
      session.mockResolvedValue('user_host');
      const response = await call();
      expect(response.status).toBe(403);
      expect((await response.json()).code).toBe('account_owner_required');
      expect(google).toEqual([]);
      expect(kvStore.get(KV_KEY)).toBe('refresh-vincent');
    });

    test(`${name}: with no owner configured even the owner is refused`, async () => {
      delete process.env.VINCENT_CLERK_USER_IDS;
      expect((await call()).status).toBe(403);
      expect(google).toEqual([]);
    });

    test(`${name}: the owner is let in`, async () => {
      expect([401, 403]).not.toContain((await call()).status);
    });
  }
});

describe('the show never includes the personal channel', () => {
  test('the default scope is the show', async () => {
    expect((await getChannelConfigs()).map(({ label }) => label)).toEqual([
      'main',
      'clips',
    ]);
    expect(
      (await getChannelConfigs('vincent')).map(({ id, label }) => [id, label]),
    ).toEqual([[VINCENT_CHANNEL_ID, 'vincent']]);
  });

  const ok = async (response: Response) =>
    expect([response.status, (await response.json()).error]).toEqual([
      200,
      undefined,
    ]);
  for (const [name, run] of [
    ['report', async () => ok(await showReport(request('report')))],
    ['comments', async () => ok(await showComments(request('comments')))],
    ['video stats sync', () => syncVideoStats()],
    ['reach sync', () => syncVideoReach()],
    ['thumbnail dates', () => fetchPublishDates()],
    ['auth status', () => getYouTubeAuthStatus()],
  ] as const) {
    test(`${name} calls Google for the show's channels only`, async () => {
      await run();
      expect(google.some((call) => call.includes('main'))).toBe(true);
      expect(touchedVincent()).toEqual([]);
    });
  }

  test("the show's reply route cannot post as the personal channel", async () => {
    const response = await showReply(
      request('comments/reply', {
        channelId: VINCENT_CHANNEL_ID,
        parentCommentId: 'c1',
        text: 'hi',
      }),
    );
    expect(response.status).toBe(400);
    expect(google).toEqual([]);
  });

  test("an unconnected personal channel leaves the show's status alone", async () => {
    kvStore.clear();
    expect(await getYouTubeAuthStatus()).toEqual({
      channelLabelsNeedingAuth: [],
      connected: true,
      status: 'connected',
    });
    expect(await getYouTubeAuthStatus('vincent')).toEqual({
      channelLabelsNeedingAuth: ['vincent'],
      connected: false,
      status: 'reauth_required',
    });
  });
});

describe('the personal account holds only its own channel', () => {
  const onlyVincent = () => {
    expect(google.length).toBeGreaterThan(0);
    expect(google.filter((call) => /\b(main|clips)\b/.test(call))).toEqual([]);
  };

  test('its report, comments and uploads', async () => {
    for (const response of [
      await report(request('vincent/report')),
      await comments(request('vincent/comments')),
    ])
      expect([response.status, (await response.json()).error]).toEqual([
        200,
        undefined,
      ]);
    expect((await loadVincentUploads()).map(({ videoId }) => videoId)).toEqual([
      'video-vincent',
    ]);
    onlyVincent();
  });

  test('its reply route cannot post as a show channel', async () => {
    const response = await reply(
      request('vincent/comments/reply', {
        channelId: 'UCmain',
        parentCommentId: 'c1',
        text: 'hi',
      }),
    );
    expect(response.status).toBe(400);
    expect(google).toEqual([]);
  });

  test('its reach is stored under its own key', async () => {
    const response = await reachCron(
      new Request('https://show.test/api/cron/vincent-reach', {
        headers: { authorization: 'Bearer cron' },
      }),
    );
    expect(response.status).toBe(200);
    onlyVincent();
    expect([...harness.redis.strings.keys()]).toEqual([
      'sss:test:v1:vincent:video-reach',
    ]);
    expect((await readVideoReach()).cursors).toEqual({});
    expect((await readVideoReach({ account: 'vincent' })).cursors).toEqual({
      vincent: '2026-11-06T00:00:00Z',
    });
  });

  test('its cron needs the secret, and does nothing while unconnected', async () => {
    const url = 'https://show.test/api/cron/vincent-reach';
    expect((await reachCron(new Request(url))).status).toBe(401);
    kvStore.clear();
    const response = await reachCron(
      new Request(url, { headers: { authorization: 'Bearer cron' } }),
    );
    expect(response.status).toBe(200);
    expect(google).toEqual([]);
  });
});

describe('connecting a channel', () => {
  test('the expected channel is saved', async () => {
    const response = await callback('vincent');
    expect(response.headers.get('Location')).toBe('https://show.test/next');
    expect(kvStore.get(KV_KEY)).toBe('new-refresh');
  });

  test('another Google channel is refused and nothing is saved', async () => {
    signedInChannel = 'UCmain';
    const response = await callback('vincent');
    const location = new URL(response.headers.get('Location') ?? '');
    expect(location.pathname).toBe('/auth/youtube');
    expect(location.searchParams.get('error')).toBe('wrong_channel');
    expect(location.searchParams.get('channel')).toBe('vincent');
    expect(kvStore.get(KV_KEY)).toBe('refresh-vincent');
  });

  test("the personal channel cannot be saved as the show's", async () => {
    const response = await callback('main');
    expect(response.headers.get('Location')).toContain('error=wrong_channel');
    expect(kvStore.has('youtube:refresh_token:main')).toBe(false);
  });
});
