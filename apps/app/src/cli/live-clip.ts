#!/usr/bin/env bun
/**
 * Live clips: press CLIP, review, then post. See docs/live-clips.md.
 *
 *   bun run --cwd apps/app live:clip                 run next to OBS
 *   bun run --cwd apps/app live:clip --replay <file> rehearse with a recording
 */
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { connectObs, type ObsClient } from '@/lib/live-clip/obs-client';
import { produceClip } from '@/lib/live-clip/produce';
import {
  createDraft,
  publishDraft,
  type ShowAccount,
  sendToChat,
  uploadClip,
  waitForPost,
} from '@/lib/live-clip/publish';
import { createHandler } from '@/lib/live-clip/server';
import { LiveClipSession } from '@/lib/live-clip/session';

const CONFIG_PATH = path.join(homedir(), '.config/shipshitshow/live-clip.json');
const OBS_SOCKET_CONFIG = path.join(
  homedir(),
  'Library/Application Support/obs-studio/plugin_config/obs-websocket/config.json',
);
const CONTENT_ROOT =
  process.env.SHIPSHITSHOW_CONTENT_ROOT ??
  path.join(homedir(), 'content/brands/shipshitshow');
const KEYCHAIN_SERVICE = 'shipshitshow-genfeed';
const RECONNECT_MS = 5_000;

interface ShowConfig extends Partial<ShowAccount> {
  chatSession?: string;
  /** The brand's content folder, when it is not the show's own. */
  contentRoot?: string;
  handle?: string;
}

interface Config {
  port: number;
  /** Keyed on the OBS scene collection name. */
  shows: Record<string, ShowConfig>;
  token: string;
}

async function loadConfig(): Promise<Config> {
  if (!existsSync(CONFIG_PATH)) {
    await mkdir(path.dirname(CONFIG_PATH), { recursive: true });
    const config: Config = {
      port: 4477,
      shows: {},
      token: randomBytes(24).toString('hex'),
    };
    await writeFile(CONFIG_PATH, `${JSON.stringify(config, null, 2)}\n`, {
      mode: 0o600,
    });
  }
  return JSON.parse(await readFile(CONFIG_PATH, 'utf8')) as Config;
}

function loadGenfeedKey(): void {
  if (process.env.GENFEED_API_KEY) return;
  const found = Bun.spawnSync([
    'security',
    ...['find-generic-password', '-s', KEYCHAIN_SERVICE, '-w'],
  ]);
  if (found.success)
    process.env.GENFEED_API_KEY = found.stdout.toString().trim();
}

const config = await loadConfig();
loadGenfeedKey();

let obs: ObsClient | null = null;
let buffer = false;
let startedBuffer = false;
let show = '';

function account(name: string): ShowAccount {
  const { brandId, credentialId, organization } = config.shows[name] ?? {};
  if (!brandId || !credentialId)
    throw new Error(`No X account is set for ${name || 'this show'}.`);
  return { brandId, credentialId, organization };
}

function postingProblem(name: string): string | null {
  try {
    account(name);
  } catch (error) {
    return (error as Error).message;
  }
  return process.env.GENFEED_API_KEY ? null : 'The Genfeed key is missing.';
}

function requireObs(): ObsClient {
  if (!obs) throw new Error('OBS is not connected.');
  return obs;
}

function clipFolder(id: string, name: string): string {
  const [day, time] = id.split('-');
  const root = config.shows[name]?.contentRoot ?? CONTENT_ROOT;
  return path.join(root, 'projects', day, 'live-clips', time);
}

const session = new LiveClipSession({
  chat: async (name, text) => {
    const chatSession = config.shows[name]?.chatSession;
    if (!chatSession) return false;
    await sendToChat(chatSession, text);
    return true;
  },
  draft: (clip) =>
    createDraft(account(clip.show), {
      assetId: clip.assetId ?? '',
      // An edited text is a new draft, never the old one under the same key.
      key: `live-clip-${clip.id}-${Bun.hash(clip.post).toString(36)}`,
      text: clip.post,
    }),
  postingProblem,
  produce: async (replay, name, id, onStep) => {
    const folder = clipFolder(id, name);
    await mkdir(folder, { recursive: true });
    await writeFile(
      path.join(folder, 'project.md'),
      `# Live clip ${id}\n\nStatus: made live, see clip.json for the cut and the drafted post.\n`,
    );
    return produceClip(replay, folder, onStep);
  },
  publish: (clip) => publishDraft(account(clip.show), clip.releaseId ?? ''),
  setScene: async (sceneName) => {
    await requireObs().request('SetCurrentProgramScene', { sceneName });
  },
  stage: async (clip) => {
    await obs?.request('SetInputSettings', {
      inputName: 'Replay Clip',
      inputSettings: { local_file: clip.video },
    });
  },
  upload: (clip) =>
    uploadClip(account(clip.show), clip.video, `live-${clip.id}.mp4`),
  waitForUrl: (clip) => waitForPost(account(clip.show), clip.releaseId ?? ''),
});

function newClipId(): string {
  const now = new Date();
  const two = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}`;
}

async function setBuffer(on: boolean): Promise<void> {
  if (on !== buffer)
    await requireObs().request(on ? 'StartReplayBuffer' : 'StopReplayBuffer');
}

async function saveReplay(): Promise<void> {
  const client = requireObs();
  if (!buffer) throw new Error('Clipping is off. Turn it on first.');
  await client.request('SaveReplayBuffer');
}

function report(error: unknown): void {
  session.message = (error as Error).message;
  console.error(session.message);
}

async function onEvent(
  type: string,
  data: Record<string, unknown>,
): Promise<void> {
  if (type === 'ReplayBufferSaved')
    await session.addReplay(String(data.savedReplayPath), show, newClipId());
  else if (type === 'ReplayBufferStateChanged')
    buffer = data.outputActive === true;
  else if (type === 'CurrentProgramSceneChanged')
    await session.sceneChanged(String(data.sceneName));
  else if (type === 'CurrentSceneCollectionChanged')
    show = String(data.sceneCollectionName);
  else if (type === 'StreamStateChanged') {
    // An active buffer locks the OBS profile, so it only runs with the stream.
    if (data.outputState === 'OBS_WEBSOCKET_OUTPUT_STARTED' && !buffer) {
      startedBuffer = true;
      await setBuffer(true);
    } else if (
      data.outputState === 'OBS_WEBSOCKET_OUTPUT_STOPPED' &&
      startedBuffer
    ) {
      startedBuffer = false;
      await setBuffer(false);
    }
  }
}

async function connect(): Promise<void> {
  try {
    const socket = JSON.parse(await readFile(OBS_SOCKET_CONFIG, 'utf8')) as {
      server_password: string;
      server_port: number;
    };
    obs = await connectObs({
      onClose: () => {
        obs = null;
        buffer = false;
        setTimeout(connect, RECONNECT_MS);
      },
      onEvent: (type, data) => {
        onEvent(type, data).catch(report);
      },
      password: socket.server_password,
      url: `ws://127.0.0.1:${socket.server_port}`,
    });
  } catch {
    setTimeout(connect, RECONNECT_MS);
    return;
  }
  try {
    const [collections, scene, replay, stream] = await Promise.all([
      obs.request<{ currentSceneCollectionName: string }>(
        'GetSceneCollectionList',
      ),
      obs.request<{ currentProgramSceneName: string }>(
        'GetCurrentProgramScene',
      ),
      obs.request<{ outputActive: boolean }>('GetReplayBufferStatus'),
      obs.request<{ outputActive: boolean }>('GetStreamStatus'),
    ]);
    show = collections.currentSceneCollectionName;
    buffer = replay.outputActive;
    await session.sceneChanged(scene.currentProgramSceneName);
    if (stream.outputActive && !buffer) {
      startedBuffer = true;
      await setBuffer(true);
    }
    console.log(`OBS connected (${show}).`);
  } catch {
    // OBS accepts connections before its scenes are loaded; closing retries.
    obs?.close();
  }
}

Bun.serve({
  fetch: createHandler({
    handle: () => config.shows[session.clip?.show ?? show]?.handle,
    obs: () => ({ buffer, connected: obs !== null }),
    port: config.port,
    postingProblem,
    saveReplay,
    session,
    toggleBuffer: () => setBuffer(!buffer),
    token: config.token,
  }),
  hostname: '127.0.0.1',
  // Posting waits for X to return the link.
  idleTimeout: 255,
  port: config.port,
});
console.log(
  `Dock: http://127.0.0.1:${config.port}/dock?t=${config.token} (private to this machine)`,
);

const rehearsal = process.argv.indexOf('--replay');
if (rehearsal > 0) {
  const source = path.resolve(process.argv[rehearsal + 1] ?? '');
  const id = newClipId();
  const name = show || 'Rehearsal';
  const folder = clipFolder(id, name);
  const replay = path.join(folder, 'replay.mp4');
  await mkdir(folder, { recursive: true });
  await copyFile(source, replay);
  session.addReplay(replay, name, id);
}
await connect();
