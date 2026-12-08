'use client';

import type { TrendSortMode } from '@shipshitshow/talking-points';
import type { TrendSource } from '@shipshitshow/types';
import { FilterSelect } from '@/components/FilterSelect';

type FilterValue = 'all' | TrendSource;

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
  sort?: TrendSortMode;
  onSortChange?: (value: TrendSortMode) => void;
}

export function TrendFilters({
  active,
  onChange,
  counts,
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

export type { FilterValue };
