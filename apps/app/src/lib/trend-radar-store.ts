import type { PreviousTrendSnapshot } from '@shipshitshow/talking-points';
import type { TrendsResponse } from '@shipshitshow/types';
import { readRedisJson, redisKey, writeRedisJson } from './redis-storage';

export const TREND_RADAR_KEY = 'trend-radar-snapshot';
export const TREND_RADAR_PREV_KEY = 'trend-radar-previous';

export interface StoredTrendRadar {
  response: TrendsResponse;
  scores: Record<string, number>;
}

function isStoredTrendRadar(value: unknown): value is StoredTrendRadar {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<StoredTrendRadar>;
  return (
    typeof candidate.response === 'object' &&
    candidate.response !== null &&
    Array.isArray(candidate.response.items) &&
    typeof candidate.response.fetchedAt === 'string' &&
    typeof candidate.scores === 'object' &&
    candidate.scores !== null
  );
}

function isPreviousSnapshot(value: unknown): value is PreviousTrendSnapshot {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<PreviousTrendSnapshot>;
  return (
    typeof candidate.fetchedAt === 'string' &&
    typeof candidate.scores === 'object' &&
    candidate.scores !== null
  );
}

export async function readTrendRadar(): Promise<StoredTrendRadar | null> {
  try {
    const stored = await readRedisJson<unknown>(redisKey(TREND_RADAR_KEY));
    return isStoredTrendRadar(stored) ? stored : null;
  } catch {
    return null;
  }
}

export async function readPreviousTrendSnapshot(): Promise<PreviousTrendSnapshot | null> {
  try {
    const stored = await readRedisJson<unknown>(redisKey(TREND_RADAR_PREV_KEY));
    return isPreviousSnapshot(stored) ? stored : null;
  } catch {
    return null;
  }
}

export async function writeTrendRadar(
  response: TrendsResponse,
): Promise<StoredTrendRadar> {
  const scores: Record<string, number> = {};
  for (const item of response.items) {
    scores[item.id] = item.score;
  }

  // Rotate current snapshot into previous snapshot when >= 30 minutes old
  // so velocity deltas stay meaningful across refreshes.
  const existing = await readTrendRadar();
  if (existing) {
    const ageMs =
      Date.parse(response.fetchedAt) - Date.parse(existing.response.fetchedAt);
    if (ageMs >= 30 * 60 * 1000) {
      await writeRedisJson(redisKey(TREND_RADAR_PREV_KEY), {
        fetchedAt: existing.response.fetchedAt,
        scores: existing.scores,
      } satisfies PreviousTrendSnapshot);
    }
  }

  const next: StoredTrendRadar = { response, scores };
  await writeRedisJson(redisKey(TREND_RADAR_KEY), next);
  return next;
}
