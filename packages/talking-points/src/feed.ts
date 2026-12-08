import type {
  TrendCoverageMatch,
  TrendItem,
  TrendSource,
  TrendSourceStatus,
  TrendsResponse,
  TrendsSearchResponse,
} from '@shipshitshow/types';
import {
  annotateTrendCoverage,
  annotateTrendVelocity,
  clusterTrendItems,
  type PreviousTrendSnapshot,
} from './cluster';
import { withShowFitItems } from './fit';
import { dedupeTrendItems, sortTrendSearchItems } from './items';
import { sortTrendItems } from './ranking';
import { isAIRelevant } from './relevance';

/** Throw from a fetcher when credentials are absent (distinct from runtime error). */
export class SourceUnconfiguredError extends Error {
  constructor(source: TrendSource) {
    super(`${source} is not configured`);
    this.name = 'SourceUnconfiguredError';
  }
}

export type TrendFetcher = () => Promise<TrendItem[]>;
export type TrendFetcherEntry = readonly [TrendSource, TrendFetcher];

export interface BuildTrendsOptions {
  pastEpisodes?: readonly TrendCoverageMatch[];
  previousSnapshot?: PreviousTrendSnapshot | null;
}

export async function buildTrendsResponse(
  fetchers: readonly TrendFetcherEntry[],
  options: BuildTrendsOptions = {},
): Promise<TrendsResponse> {
  const sources: Record<TrendSource, TrendSourceStatus> = {
    github: 'unconfigured',
    hackernews: 'unconfigured',
    reddit: 'unconfigured',
    watchlist: 'unconfigured',
    x: 'unconfigured',
    youtube: 'unconfigured',
  };

  const results = await Promise.allSettled(
    fetchers.map(async ([source, fetcher]) => {
      try {
        const items = await fetcher();
        sources[source] = 'ok';
        return items;
      } catch (error) {
        sources[source] =
          error instanceof SourceUnconfiguredError ? 'unconfigured' : 'error';
        throw error;
      }
    }),
  );

  const items: TrendItem[] = [];
  for (const result of results) {
    if (result.status === 'fulfilled') {
      items.push(...result.value);
    }
  }

  // Score show-fit BEFORE relevance filtering so high-fit B2B operator stories
  // survive even when they omit legacy AI keywords.
  const scored = withShowFitItems(dedupeTrendItems(items)).filter(isAIRelevant);
  const clustered = clusterTrendItems(scored);
  const withVelocity = annotateTrendVelocity(
    clustered,
    options.previousSnapshot,
  );
  const withCoverage = options.pastEpisodes?.length
    ? annotateTrendCoverage(withVelocity, options.pastEpisodes)
    : withVelocity;

  return {
    fetchedAt: new Date().toISOString(),
    items: sortTrendItems(withCoverage),
    sources,
  };
}

export async function buildTrendsSearchResponse(
  query: string,
  searchers: TrendFetcher[],
): Promise<TrendsSearchResponse> {
  const trimmedQuery = query.trim();
  if (!trimmedQuery) {
    return {
      items: [],
      query: trimmedQuery,
    };
  }

  const results = await Promise.allSettled(
    searchers.map((searcher) => searcher()),
  );

  const items: TrendItem[] = [];
  for (const result of results) {
    if (result.status === 'fulfilled') {
      items.push(...result.value);
    }
  }

  return {
    items: sortTrendSearchItems(
      clusterTrendItems(withShowFitItems(dedupeTrendItems(items))),
    ),
    query: trimmedQuery,
  };
}
