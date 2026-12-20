/** One live session: the clip under review and what each key may do to it. */

import type { ProducedClip } from './produce';
import { cleanPost, postProblem } from './selection';

export const REPLAY_SCENE = '10 Replay';

export type Phase = 'ready' | 'posting' | 'posted' | 'failed' | 'unconfirmed';

export interface ClipState extends ProducedClip {
  assetId?: string;
  id: string;
  note?: string;
  phase: Phase;
  releaseId?: string;
  reviewed: boolean;
  show: string;
  url?: string;
}

export interface SessionDeps {
  chat: (show: string, text: string) => Promise<boolean>;
  draft: (clip: ClipState) => Promise<string>;
  /** Null when the show has an X account, else why it cannot post. */
  postingProblem: (show: string) => string | null;
  produce: (
    replay: string,
    show: string,
    id: string,
    onStep: (step: string) => void,
  ) => Promise<ProducedClip>;
  publish: (clip: ClipState) => Promise<void>;
  setScene: (scene: string) => Promise<void>;
  /** Loads the clip in the replay scene. */
  stage: (clip: ClipState) => Promise<void>;
  upload: (clip: ClipState) => Promise<string>;
  waitForUrl: (clip: ClipState) => Promise<string | null>;
}

export class LiveClipSession {
  clip: ClipState | null = null;
  message = '';
  scene = '';
  step = '';
  private held: ClipState | null = null;
  private lastScene = '';
  private queue: Promise<void> = Promise.resolve();
  private uploads = new Map<string, Promise<string>>();

  constructor(private readonly deps: SessionDeps) {}

  get waiting(): boolean {
    return this.held !== null;
  }

  /** Replays are cut one after another, in the order the key was pressed. */
  addReplay(replay: string, show: string, id: string): Promise<void> {
    this.queue = this.queue.then(async () => {
      this.message = '';
      try {
        const produced = await this.deps.produce(replay, show, id, (step) => {
          this.step = step;
        });
        this.held = { ...produced, id, phase: 'ready', reviewed: false, show };
        await this.showHeld();
      } catch (error) {
        this.message = (error as Error).message;
      } finally {
        this.step = '';
      }
    });
    return this.queue;
  }

  async sceneChanged(scene: string): Promise<void> {
    if (scene === REPLAY_SCENE) {
      if (this.clip) this.clip.reviewed = true;
    } else this.lastScene = scene;
    this.scene = scene;
    await this.showHeld();
  }

  markReviewed(id: string): void {
    this.current(id).reviewed = true;
  }

  setText(id: string, text: string): void {
    const clip = this.current(id);
    if (!['ready', 'failed'].includes(clip.phase) || clip.releaseId)
      throw new Error('This post can no longer be edited.');
    clip.post = cleanPost(text);
  }

  /** On air with the replay, or back to the scene before it. */
  async toggleReplay(): Promise<void> {
    if (this.scene === REPLAY_SCENE) {
      if (this.lastScene) await this.deps.setScene(this.lastScene);
      return;
    }
    if (!this.clip) throw new Error('There is no clip to replay.');
    await this.deps.setScene(REPLAY_SCENE);
  }

  async skip(): Promise<void> {
    if (this.clip?.phase === 'posting')
      throw new Error('The post is already on its way.');
    if (this.scene === REPLAY_SCENE) await this.toggleReplay();
    this.clip = null;
    await this.showHeld();
  }

  /** The host's POST press. The only path that makes anything public. */
  async post(id = this.clip?.id ?? ''): Promise<void> {
    const clip = this.current(id);
    if (clip.phase === 'unconfirmed')
      throw new Error('Check X first: this clip may already be posted.');
    if (clip.phase !== 'ready' && clip.phase !== 'failed')
      throw new Error('This clip was already posted.');
    if (!clip.reviewed)
      throw new Error('Play the clip first, on air or in the dock.');
    const problem =
      this.deps.postingProblem(clip.show) ?? postProblem(clip.post);
    if (problem) throw new Error(problem);

    clip.phase = 'posting';
    clip.note = undefined;
    try {
      clip.assetId = await this.upload(clip);
      clip.releaseId ??= await this.deps.draft(clip);
    } catch (error) {
      clip.phase = 'failed';
      clip.note = `Not posted. ${(error as Error).message}`;
      return;
    }
    try {
      await this.deps.publish(clip);
      clip.url = (await this.deps.waitForUrl(clip)) ?? undefined;
    } catch (error) {
      // The request went out, so a second press could post twice.
      clip.phase = 'unconfirmed';
      clip.note = `Check X before trying again. ${(error as Error).message}`;
      return;
    }
    clip.phase = clip.url ? 'posted' : 'unconfirmed';
    if (!clip.url) {
      clip.note = 'Sent, but X has not returned the link yet. Check X.';
      return;
    }
    try {
      const sent = await this.deps.chat(clip.show, `Clip: ${clip.url}`);
      clip.note = sent ? 'Link sent to the chat.' : undefined;
    } catch (error) {
      clip.note = (error as Error).message;
    }
    await this.showHeld();
  }

  private current(id: string): ClipState {
    if (!this.clip || this.clip.id !== id)
      throw new Error('That clip is no longer the current one.');
    return this.clip;
  }

  private upload(clip: ClipState): Promise<string> {
    let upload = this.uploads.get(clip.id);
    if (!upload) {
      upload = this.deps.upload(clip);
      this.uploads.set(clip.id, upload);
      upload.catch(() => this.uploads.delete(clip.id));
    }
    return upload;
  }

  /** A new clip never replaces one that is on air or being posted. */
  private async showHeld(): Promise<void> {
    if (
      !this.held ||
      this.scene === REPLAY_SCENE ||
      this.clip?.phase === 'posting'
    )
      return;
    const clip = this.held;
    this.held = null;
    this.clip = clip;
    if (!this.deps.postingProblem(clip.show))
      this.upload(clip).catch(() => undefined);
    await this.deps.stage(clip);
  }
}
