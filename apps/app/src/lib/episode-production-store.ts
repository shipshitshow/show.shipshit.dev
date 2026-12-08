import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  type EpisodeProductionPatch,
  type EpisodeProductionState,
  emptyProductionState,
  mergeProductionState,
} from './episode-production';
import {
  createWritableStorageError,
  getProducerStorageBackend,
} from './producer-storage';
import { readRedisJson, redisKey, writeRedisJson } from './redis-storage';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function assertDate(date: string) {
  if (!DATE_PATTERN.test(date)) {
    throw new Error('Episode date must be YYYY-MM-DD.');
  }
}

function localFile(date: string) {
  const base = process.env.APP_DATA_DIR || path.join(process.cwd(), 'data');
  return path.join(base, 'episode-prod', `${date}.json`);
}

export async function readEpisodeProduction(
  date: string,
): Promise<EpisodeProductionState> {
  assertDate(date);
  const backend = getProducerStorageBackend();
  const fallback = emptyProductionState(date);

  if (backend === 'redis') {
    try {
      const stored = await readRedisJson<Partial<EpisodeProductionState>>(
        redisKey('episode-prod', date),
      );
      if (!stored) return fallback;
      return mergeProductionState(
        fallback,
        stored,
        stored.updatedAt ?? fallback.updatedAt ?? new Date().toISOString(),
      );
    } catch {
      return fallback;
    }
  }

  if (backend === 'read-only') return fallback;

  try {
    const raw = await readFile(localFile(date), 'utf8');
    const parsed = JSON.parse(raw) as Partial<EpisodeProductionState>;
    return mergeProductionState(
      fallback,
      parsed,
      parsed.updatedAt ?? new Date().toISOString(),
    );
  } catch {
    return fallback;
  }
}

export async function updateEpisodeProduction(
  date: string,
  patch: EpisodeProductionPatch,
): Promise<EpisodeProductionState> {
  assertDate(date);
  const backend = getProducerStorageBackend();
  if (backend === 'read-only') {
    throw createWritableStorageError('episode production');
  }

  const current = await readEpisodeProduction(date);
  const next = mergeProductionState(current, patch);

  if (backend === 'redis') {
    await writeRedisJson(redisKey('episode-prod', date), next);
    return next;
  }

  const file = localFile(date);
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${randomUUID()}.tmp`;
  await writeFile(tmp, `${JSON.stringify(next, null, 2)}\n`, { flag: 'wx' });
  await rename(tmp, file);
  return next;
}
