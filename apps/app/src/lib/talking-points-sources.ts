import {
  fetchGitHubTrending,
  fetchHNTrending,
  fetchRedditTrending,
  fetchWatchlistTrending,
  fetchXTrending,
  fetchYouTubeTrending,
  SourceUnconfiguredError,
  searchGitHub,
  searchHN,
  searchReddit,
  searchX,
  searchYouTube,
} from '@shipshitshow/talking-points';
import type { TrendItem } from '@shipshitshow/types';
import { cachedFetch, TTL } from '@/lib/youtube/cache';
import {
  getAccessToken,
  getChannelConfigs,
  hasYouTubeCredentials,
} from '@/lib/youtube/token';

async function getYouTubeAccessToken(): Promise<string | null> {
  if (!hasYouTubeCredentials()) return null;

  const configs = await getChannelConfigs();
  if (configs.length === 0) return null;

  try {
    return await getAccessToken(configs[0]);
  } catch {
    return null;
  }
}

function getXBearerToken(): string | null {
  return process.env.X_BEARER_TOKEN?.trim() || null;
}

function getYouTubeApiKey(): string | null {
  return process.env.YOUTUBE_API_KEY?.trim() || null;
}

function getGitHubToken(): string | undefined {
  return process.env.GITHUB_TOKEN?.trim() || undefined;
}

export async function fetchAppHNTrending(): Promise<TrendItem[]> {
  return cachedFetch('trends:hn:feed', TTL.TREND_DISCOVERY, () =>
    fetchHNTrending(),
  );
}

export async function searchAppHN(query: string): Promise<TrendItem[]> {
  return cachedFetch(
    `trends:hn:search:${query.toLowerCase()}`,
    TTL.TREND_SEARCH,
    () => searchHN(query),
  );
}

export async function fetchAppRedditTrending(): Promise<TrendItem[]> {
  return cachedFetch('trends:reddit:feed', TTL.TREND_DISCOVERY, () =>
    fetchRedditTrending(),
  );
}

export async function searchAppReddit(query: string): Promise<TrendItem[]> {
  return cachedFetch(
    `trends:reddit:search:${query.toLowerCase()}`,
    TTL.TREND_SEARCH,
    () => searchReddit(query),
  );
}

export async function fetchAppGitHubTrending(): Promise<TrendItem[]> {
  return cachedFetch('trends:github:feed', TTL.TREND_DISCOVERY, () =>
    fetchGitHubTrending({ token: getGitHubToken() }),
  );
}

export async function searchAppGitHub(query: string): Promise<TrendItem[]> {
  return cachedFetch(
    `trends:github:search:${query.toLowerCase()}`,
    TTL.TREND_SEARCH,
    () => searchGitHub(query, { token: getGitHubToken() }),
  );
}

export async function fetchAppWatchlistTrending(): Promise<TrendItem[]> {
  const accessToken = await getYouTubeAccessToken();
  const apiKey = getYouTubeApiKey();
  return cachedFetch('trends:watchlist:feed', TTL.TREND_DISCOVERY, () =>
    fetchWatchlistTrending({
      accessToken: accessToken ?? undefined,
      apiKey: apiKey ?? undefined,
    }),
  );
}

export async function fetchAppXTrending(): Promise<TrendItem[]> {
  const bearerToken = getXBearerToken();
  if (!bearerToken) throw new SourceUnconfiguredError('x');

  return cachedFetch('trends:x:feed', TTL.TREND_DISCOVERY, () =>
    fetchXTrending({ bearerToken }),
  );
}

export async function searchAppX(query: string): Promise<TrendItem[]> {
  const bearerToken = getXBearerToken();
  if (!bearerToken) return [];

  return cachedFetch(
    `trends:x:search:${query.toLowerCase()}`,
    TTL.TREND_SEARCH,
    () => searchX(query, { bearerToken }),
  );
}

export async function fetchAppYouTubeTrending(): Promise<TrendItem[]> {
  const accessToken = await getYouTubeAccessToken();
  const apiKey = getYouTubeApiKey();
  if (!accessToken && !apiKey) throw new SourceUnconfiguredError('youtube');

  return cachedFetch('trends:youtube:feed', TTL.TREND_DISCOVERY, () =>
    fetchYouTubeTrending({
      accessToken: accessToken ?? undefined,
      apiKey: apiKey ?? undefined,
    }),
  );
}

export async function searchAppYouTube(query: string): Promise<TrendItem[]> {
  const accessToken = await getYouTubeAccessToken();
  const apiKey = getYouTubeApiKey();
  if (!accessToken && !apiKey) return [];

  return cachedFetch(
    `trends:youtube:search:${query.toLowerCase()}`,
    TTL.TREND_SEARCH,
    () =>
      searchYouTube(query, {
        accessToken: accessToken ?? undefined,
        apiKey: apiKey ?? undefined,
      }),
  );
}
