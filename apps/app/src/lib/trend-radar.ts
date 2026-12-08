import { buildTrendsResponse } from '@shipshitshow/talking-points';
import type { TrendCoverageMatch, TrendsResponse } from '@shipshitshow/types';
import { listLivestreamArchive } from './livestreams-store';
import {
  fetchAppGitHubTrending,
  fetchAppHNTrending,
  fetchAppRedditTrending,
  fetchAppWatchlistTrending,
  fetchAppXTrending,
  fetchAppYouTubeTrending,
} from './talking-points-sources';
import {
  readPreviousTrendSnapshot,
  readTrendRadar,
  writeTrendRadar,
} from './trend-radar-store';

/** Max age before `/api/trends` refreshes from upstream sources. */
const RADAR_MAX_AGE_MS = 15 * 60 * 1000;

async function loadPastEpisodes(): Promise<TrendCoverageMatch[]> {
  try {
    const archive = await listLivestreamArchive();
    return archive.map((item) => ({
      date: item.date,
      href: item.videoId
        ? `/content/livestreams/${encodeURIComponent(item.videoId)}/talking-points`
        : `/content/livestreams/${encodeURIComponent(item.date)}/talking-points`,
      title: item.title,
    }));
  } catch {
    return [];
  }
}

export async function refreshTrendRadar(): Promise<TrendsResponse> {
  const [previousSnapshot, pastEpisodes] = await Promise.all([
    readPreviousTrendSnapshot(),
    loadPastEpisodes(),
  ]);

  const response = await buildTrendsResponse(
    [
      ['hackernews', fetchAppHNTrending],
      ['reddit', fetchAppRedditTrending],
      ['watchlist', fetchAppWatchlistTrending],
      ['github', fetchAppGitHubTrending],
      ['youtube', fetchAppYouTubeTrending],
      ['x', fetchAppXTrending],
    ] as const,
    { pastEpisodes, previousSnapshot },
  );

  // Best-effort snapshot persistence so velocity deltas accumulate.
  try {
    await writeTrendRadar(response);
  } catch {
    // Redis unavailable locally — live response still works.
  }

  return response;
}

export async function loadTrendRadar({
  force = false,
}: {
  force?: boolean;
} = {}): Promise<TrendsResponse> {
  if (!force) {
    const stored = await readTrendRadar();
    if (stored) {
      const ageMs = Date.now() - Date.parse(stored.response.fetchedAt);
      if (Number.isFinite(ageMs) && ageMs < RADAR_MAX_AGE_MS) {
        return stored.response;
      }
    }
  }
  return refreshTrendRadar();
}
