'use client';

import { Button } from '@shipshitshow/ui';
import { FilterSelect } from '@/components/FilterSelect';

interface TrendActionBarProps {
  selectedCount: number;
  targetDate: string;
  targetDateOptions: Array<{ label: string; value: string }>;
  onTargetDateChange: (date: string) => void;
  onGoDeeper: () => void;
  onCheckX: () => void;
  onDraftBrief: () => void;
  onAddToLivestream: () => void;
  deepDiveLoading: boolean;
  manualXLoading: boolean;
  briefLoading: boolean;
  addingToLivestream: boolean;
}

export function TrendActionBar({
  selectedCount,
  targetDate,
  targetDateOptions,
  onTargetDateChange,
  onGoDeeper,
  onCheckX,
  onDraftBrief,
  onAddToLivestream,
  deepDiveLoading,
  manualXLoading,
  briefLoading,
  addingToLivestream,
}: TrendActionBarProps) {
  return (
    <div className="z-10 -mx-1 shrink-0 border-t border-surface-border bg-surface px-1 pt-4 pb-1">
      <div className="flex flex-wrap items-center gap-2">
        <FilterSelect
          label="Target show"
          value={targetDate}
          onChange={onTargetDateChange}
          options={targetDateOptions}
        />
        <Button
          onClick={onGoDeeper}
          disabled={selectedCount === 0 || deepDiveLoading}
          className="text-xs hover:border-accent-red/40"
        >
          {deepDiveLoading ? 'Searching...' : 'Go Deeper'}
        </Button>
        <Button
          onClick={onCheckX}
          disabled={selectedCount === 0 || manualXLoading}
          className="text-xs hover:border-accent-red/40"
        >
          {manualXLoading ? 'Checking X...' : 'Check X'}
        </Button>
        <Button
          onClick={onDraftBrief}
          disabled={selectedCount === 0 || briefLoading}
          className="text-xs hover:border-accent-red/40"
        >
          {briefLoading ? 'Drafting...' : 'Draft Brief'}
        </Button>
        <Button
          onClick={onAddToLivestream}
          disabled={selectedCount === 0 || addingToLivestream}
          className="text-xs bg-accent-red/10 text-text-primary hover:bg-accent-red/20 hover:text-text-primary"
        >
          {addingToLivestream ? 'Adding...' : `Add to Show (${selectedCount})`}
        </Button>
      </div>
    </div>
  );
}
