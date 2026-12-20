/** Small obs-websocket 5.x client: identify, requests and events. */
import { createHash } from 'node:crypto';

type Data = Record<string, unknown>;
interface ObsMessage {
  d: Data;
  op: number;
}

const REQUEST_TIMEOUT_MS = 10_000;

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('base64');
}

export function obsAuthentication(
  password: string,
  salt: string,
  challenge: string,
): string {
  return sha256(sha256(password + salt) + challenge);
}

export interface ObsClient {
  close: () => void;
  request: <T = Data>(type: string, data?: Data) => Promise<T>;
}

export interface ObsOptions {
  onClose: () => void;
  onEvent: (type: string, data: Data) => void;
  password: string;
  url: string;
}

export function connectObs(options: ObsOptions): Promise<ObsClient> {
  const socket = new WebSocket(options.url);
  const pending = new Map<
    string,
    { reject: (error: Error) => void; resolve: (data: unknown) => void }
  >();
  let nextId = 0;

  const request = <T>(type: string, data: Data = {}): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      if (socket.readyState !== WebSocket.OPEN) {
        reject(new Error('OBS is not connected.'));
        return;
      }
      nextId += 1;
      const requestId = String(nextId);
      const timer = setTimeout(() => {
        pending.delete(requestId);
        reject(new Error(`OBS did not answer ${type}.`));
      }, REQUEST_TIMEOUT_MS);
      pending.set(requestId, {
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
        resolve: (value) => {
          clearTimeout(timer);
          resolve(value as T);
        },
      });
      socket.send(
        JSON.stringify({
          d: { requestData: data, requestId, requestType: type },
          op: 6,
        }),
      );
    });

  return new Promise((resolve, reject) => {
    let identified = false;
    socket.onmessage = (event) => {
      const { d, op } = JSON.parse(String(event.data)) as ObsMessage;
      if (op === 0) {
        const auth = d.authentication as
          | { challenge: string; salt: string }
          | undefined;
        socket.send(
          JSON.stringify({
            d: {
              rpcVersion: 1,
              ...(auth && {
                authentication: obsAuthentication(
                  options.password,
                  auth.salt,
                  auth.challenge,
                ),
              }),
            },
            op: 1,
          }),
        );
      } else if (op === 2) {
        identified = true;
        resolve({ close: () => socket.close(), request });
      } else if (op === 5) {
        options.onEvent(String(d.eventType), (d.eventData ?? {}) as Data);
      } else if (op === 7) {
        const id = String(d.requestId);
        const waiting = pending.get(id);
        pending.delete(id);
        const status = d.requestStatus as { comment?: string; result: boolean };
        if (status.result) waiting?.resolve(d.responseData ?? {});
        else
          waiting?.reject(
            new Error(
              `OBS refused ${String(d.requestType)}: ${status.comment ?? 'no reason given'}`,
            ),
          );
      }
    };
    socket.onclose = (event) => {
      for (const waiting of pending.values())
        waiting.reject(new Error('OBS disconnected.'));
      pending.clear();
      if (identified) options.onClose();
      else
        reject(
          new Error(
            event.code === 4009
              ? 'OBS refused the WebSocket password.'
              : 'OBS is not reachable.',
          ),
        );
    };
  });
}
