import { ContentCard } from '@/components/content/ContentCard';
import { LinkFilterSelect } from '@/components/FilterSelect';
import {
  type ContentItem,
  filterContent,
  parseType,
  TYPE_FILTERS,
} from '@/lib/content-library';
import { logError } from '@/lib/logger';
import { parseSort, VIDEO_SORTS } from '@/lib/video-stats';
import { loadVincentUploads } from '@/lib/vincent-uploads';

export interface UploadsSearchParams {
  sort?: string;
  type?: string;
}

function Filter({
  label,
  name,
  options,
  selected,
}: {
  label: string;
  name: 'sort' | 'type';
  options: ReadonlyArray<{ id: string; label: string }>;
  selected: { sort: string; type: string };
}) {
  return (
    <LinkFilterSelect
      label={label}
      value={selected[name]}
      options={options.map(({ id, label: text }) => ({
        label: text,
        value: id,
      }))}
      hrefs={Object.fromEntries(
        options.map(({ id }) => [
          id,
          `/vincent/uploads?${new URLSearchParams({ ...selected, [name]: id })}`,
        ]),
      )}
    />
  );
}

/** Every upload of Vincent's channel in the show's card grid. */
export async function VincentUploads({
  searchParams,
}: {
  searchParams: UploadsSearchParams;
}) {
  const selected = {
    sort: parseSort(searchParams.sort),
    type: parseType(searchParams.type ?? 'all'),
  };
  let items: ContentItem[] | null = null;
  try {
    items = await loadVincentUploads();
  } catch (error) {
    logError('vincent.uploads_failed', error);
  }
  const shown = filterContent(items ?? [], {
    ...selected,
    channel: 'all',
    missing: false,
  });

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Uploads</h1>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Filter
            label="Type"
            name="type"
            options={TYPE_FILTERS}
            selected={selected}
          />
          <Filter
            label="Sort"
            name="sort"
            options={VIDEO_SORTS}
            selected={selected}
          />
        </div>
      </div>
      {shown.length > 0 ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-x-4 gap-y-6">
          {shown.map((item) => (
            <ContentCard key={item.key} item={item} transcripts={false} />
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-surface-border bg-surface-card/40 p-8 text-center">
          <p className="text-sm font-medium text-text-primary">
            {items === null
              ? 'YouTube did not return the uploads. Reload in a moment.'
              : items.length === 0
                ? 'No uploads yet.'
                : 'Nothing matches these filters.'}
          </p>
        </div>
      )}
    </div>
  );
}
