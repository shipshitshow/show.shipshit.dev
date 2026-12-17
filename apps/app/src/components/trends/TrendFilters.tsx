'use client';

import type { TrendSortMode } from '@shipshitshow/talking-points';
import type { TrendSource } from '@shipshitshow/types';
import { FilterSelect } from '@/components/FilterSelect';

type FilterValue = 'all' | TrendSource;
type Trend2027Lens = 'all' | 'named_tool' | 'test_ready';

const FILTERS: FilterValue[] = [
  'all',
  'watchlist',
  'hackernews',
  'reddit',
  'github',
  'youtube',
  'x',
];

const LABELS: Record<FilterValue, string> = {
  all: 'All sources',
  github: 'GitHub',
  hackernews: 'Hacker News',
  reddit: 'Reddit',
  watchlist: 'Watchlist',
  x: 'X',
  youtube: 'YouTube',
};

const SORT_OPTIONS: Array<{ label: string; value: TrendSortMode }> = [
  { label: 'Recommended', value: 'recommended' },
  { label: 'Cross-platform', value: 'clusters' },
  { label: 'Velocity', value: 'velocity' },
  { label: 'Show fit', value: 'fit' },
  { label: 'Newest', value: 'newest' },
];

interface TrendFiltersProps {
  active: FilterValue;
  onChange: (value: FilterValue) => void;
  counts: Partial<Record<FilterValue, number>>;
  lens?: Trend2027Lens;
  lensCounts?: Partial<Record<Trend2027Lens, number>>;
  onLensChange?: (value: Trend2027Lens) => void;
  sort?: TrendSortMode;
  onSortChange?: (value: TrendSortMode) => void;
}

export function TrendFilters({
  active,
  onChange,
  counts,
  lens = 'all',
  lensCounts,
  onLensChange,
  sort = 'recommended',
  onSortChange,
}: TrendFiltersProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <FilterSelect
        label="Source"
        value={active}
        onChange={onChange}
        options={FILTERS.map((value) => ({
          label: `${LABELS[value]} · ${counts[value] ?? 0}`,
          value,
        }))}
      />
      {onLensChange && (
        <FilterSelect
          label="2027 Lens"
          value={lens}
          onChange={onLensChange}
          options={[
            {
              label: `All trends · ${lensCounts?.all ?? counts.all ?? 0}`,
              value: 'all',
            },
            {
              label: `Test-ready (tool + job) · ${lensCounts?.test_ready ?? 0}`,
              value: 'test_ready',
            },
            {
              label: `Named tool (5×) · ${lensCounts?.named_tool ?? 0}`,
              value: 'named_tool',
            },
          ]}
        />
      )}
      {onSortChange && (
        <FilterSelect
          label="Sort"
          value={sort}
          onChange={onSortChange}
          options={SORT_OPTIONS}
        />
      )}
    </div>
  );
}

export type { FilterValue, Trend2027Lens };
