import { readRedisJson, redisKey, writeRedisJson } from './redis-storage';
import {
  emptyStatsHistory,
  isVideoStatsHistory,
  VIDEO_STATS_HISTORY_KEY,
  type VideoStatsHistory,
} from './video-stats-history';

const historyKey = () => redisKey(VIDEO_STATS_HISTORY_KEY);

export async function readVideoStatsHistory(options?: {
  strict?: boolean;
}): Promise<VideoStatsHistory> {
  try {
    const stored = await readRedisJson<unknown>(historyKey(), options);
    return isVideoStatsHistory(stored) ? stored : emptyStatsHistory();
  } catch (error) {
    if (options?.strict) throw error;
    return emptyStatsHistory();
  }
}

export async function writeVideoStatsHistory(
  history: VideoStatsHistory,
): Promise<void> {
  await writeRedisJson(historyKey(), history);
}
