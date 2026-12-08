export type TrendSource =
  | 'hackernews'
  | 'reddit'
  | 'youtube'
  | 'x'
  | 'github'
  | 'watchlist';
export type TrendSourceStatus = 'ok' | 'error' | 'manual' | 'unconfigured';

export interface TrendCoverageMatch {
  date: string;
  href: string;
  title: string;
}

export interface TrendItem {
  id: string;
  title: string;
  url: string;
  source: TrendSource;
  score: number;
  commentCount: number;
  timestamp: string;
  summary?: string;
  subreddit?: string;
  author?: string;
  thumbnail?: string;
  showScore?: number;
  showReasons?: string[];
  /** Points/views gained per hour (live estimate or snapshot delta). */
  velocityPerHour?: number;
  /** Cross-platform story cluster metadata when >= 2 sources cover the same story. */
  clusterId?: string;
  clusterSources?: TrendSource[];
  clusterSize?: number;
  /** Watchlist video outlier ratio vs that channel's median views. */
  outlierScore?: number;
  /** Existing episode that already covered a closely matching topic. */
  coveredBy?: TrendCoverageMatch | null;
}

export interface TrendsResponse {
  items: TrendItem[];
  fetchedAt: string;
  sources: Record<TrendSource, TrendSourceStatus>;
}

export interface TrendsSearchResponse {
  items: TrendItem[];
  query: string;
}
