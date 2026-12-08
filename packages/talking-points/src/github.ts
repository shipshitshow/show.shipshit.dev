import type { TrendItem } from '@shipshitshow/types';
import { dedupeTrendItems } from './items';

const GITHUB_SEARCH_API = 'https://api.github.com/search/repositories';

interface GitHubRepo {
  id: number;
  full_name: string;
  html_url: string;
  description: string | null;
  stargazers_count: number;
  open_issues_count: number;
  created_at: string;
  pushed_at: string;
  owner?: { login?: string };
  topics?: string[];
}

export interface GitHubSourceOptions {
  token?: string;
  daysBack?: number;
  perPage?: number;
}

function isoDateDaysAgo(days: number): string {
  const d = new Date(Date.now() - days * 86_400_000);
  return d.toISOString().slice(0, 10);
}

function toTrendItem(repo: GitHubRepo): TrendItem {
  const topics = repo.topics?.slice(0, 5).join(', ');
  const summaryParts = [
    repo.description?.trim(),
    topics ? `Topics: ${topics}` : null,
  ].filter(Boolean);

  return {
    author: repo.owner?.login,
    commentCount: repo.open_issues_count,
    id: `gh-${repo.id}`,
    score: repo.stargazers_count,
    source: 'github',
    summary: summaryParts.join(' · ') || undefined,
    timestamp: repo.created_at,
    title: `${repo.full_name}${repo.description ? ` — ${repo.description.slice(0, 90)}` : ''}`,
    url: repo.html_url,
  };
}

async function runGitHubSearch(
  query: string,
  perPage: number,
  token?: string,
): Promise<TrendItem[]> {
  const params = new URLSearchParams({
    order: 'desc',
    per_page: String(perPage),
    q: query,
    sort: 'stars',
  });
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'ShipShitShow/1.0',
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${GITHUB_SEARCH_API}?${params}`, {
    headers,
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    throw new Error(`GitHub search error: ${res.status}`);
  }
  const data = (await res.json()) as { items?: GitHubRepo[] };
  return (data.items ?? []).map(toTrendItem);
}

export async function fetchGitHubTrending({
  daysBack = 7,
  perPage = 15,
  token,
}: GitHubSourceOptions = {}): Promise<TrendItem[]> {
  const since = isoDateDaysAgo(daysBack);
  const queries = [
    `(ai OR llm OR agent OR mcp OR claude OR codex) created:>=${since} stars:>=50`,
    `(automation OR saas OR self-hosted OR voice-agent OR workflow) created:>=${since} stars:>=50`,
  ];

  const results = await Promise.allSettled(
    queries.map((q) => runGitHubSearch(q, perPage, token)),
  );
  const items: TrendItem[] = [];
  let succeeded = 0;

  for (const result of results) {
    if (result.status !== 'fulfilled') continue;
    succeeded++;
    items.push(...result.value);
  }

  if (succeeded === 0) {
    throw new Error('GitHub trending search failed');
  }

  return dedupeTrendItems(items);
}

export async function searchGitHub(
  query: string,
  { perPage = 15, token }: GitHubSourceOptions = {},
): Promise<TrendItem[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  return runGitHubSearch(`${trimmed} stars:>=20`, perPage, token);
}
