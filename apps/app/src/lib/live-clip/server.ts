/** Local HTTP face of a session: dock, on-air card and Stream Deck keys. */
import { CARD_PAGE, DOCK_PAGE } from './pages';
import { type LiveClipSession, REPLAY_SCENE } from './session';

export interface ServerContext {
  handle: () => string | undefined;
  obs: () => { buffer: boolean; connected: boolean };
  port: number;
  postingProblem: (show: string) => string | null;
  /** Saves the last minutes; OBS then reports the file. */
  saveReplay: () => Promise<void>;
  session: LiveClipSession;
  toggleBuffer: () => Promise<void>;
  token: string;
}

type Act = (body: { id?: string; text?: string }) => Promise<void> | void;

export function createHandler(
  context: ServerContext,
): (request: Request) => Promise<Response> {
  const { port, session, token } = context;
  const hosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);

  const acts: Record<string, Act> = {
    buffer: () => context.toggleBuffer(),
    clip: () => context.saveReplay(),
    post: ({ id }) => session.post(id),
    replay: () => session.toggleReplay(),
    reviewed: ({ id }) => session.markReviewed(id ?? ''),
    skip: () => session.skip(),
    text: ({ id, text }) => session.setText(id ?? '', text ?? ''),
  };
  const keys = new Set(['clip', 'post', 'replay', 'skip']);

  const act = async (
    name: string,
    body: Parameters<Act>[0],
  ): Promise<Response> => {
    try {
      await acts[name](body);
      return Response.json({ ok: true });
    } catch (error) {
      const message = (error as Error).message;
      session.message = message;
      return Response.json({ error: message }, { status: 409 });
    }
  };

  const html = (page: string) =>
    new Response(page, {
      headers: {
        'Cache-Control': 'no-store',
        'Content-Type': 'text/html; charset=utf-8',
        'Referrer-Policy': 'no-referrer',
      },
    });

  return async (request) => {
    const url = new URL(request.url);
    // The host check stops a website from reaching this through DNS rebinding.
    if (!hosts.has(request.headers.get('host') ?? ''))
      return new Response('Not found', { status: 404 });
    const given =
      request.headers.get('x-live-clip-token') ?? url.searchParams.get('t');
    if (given !== token) return new Response('Not found', { status: 404 });

    const [, area, name = ''] = url.pathname.split('/');
    if (area === 'dock') return html(DOCK_PAGE);
    if (area === 'card') return html(CARD_PAGE);
    if (area === 'state') {
      const { buffer, connected } = context.obs();
      const clip = session.clip;
      return Response.json({
        buffer,
        clip: clip && {
          id: clip.id,
          note: clip.note,
          phase: clip.phase,
          post: clip.post,
          reason: clip.reason,
          reviewed: clip.reviewed,
          url: clip.url,
        },
        handle: context.handle(),
        message: session.message,
        obs: connected,
        onAir: session.scene === REPLAY_SCENE,
        postingProblem: clip && context.postingProblem(clip.show),
        step: session.step,
        waiting: session.waiting,
      });
    }
    if (area === 'video' && session.clip?.id === name)
      return new Response(Bun.file(session.clip.video));
    // Stream Deck's Website action can only send a GET.
    if (area === 'key' && keys.has(name)) return act(name, {});
    if (
      area === 'act' &&
      request.method === 'POST' &&
      Object.hasOwn(acts, name)
    )
      return act(name, await request.json());
    return new Response('Not found', { status: 404 });
  };
}
