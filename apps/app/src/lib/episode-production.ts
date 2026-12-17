/**
 * Per-episode production state bridging pre-prod, live on-air, and post-prod:
 * - Pre-flight board (title promise, cold open, Vincent & Mitchell verdicts)
 * - Live on-air clip/take markers (elapsed timestamps for `$clips` / `takes/pick.py`)
 * - 7 pipeline gates (covering Vincent's 5 sign-off points in weekly-pipeline.md)
 */

import {
  type PlannedShortHook,
  SERIES_TEMPLATES,
  type SeriesTemplateId,
} from './funnel-2027';

export type ProductionGateKey =
  | 'board'
  | 'grade_asr'
  | 'recap'
  | 'sample_short'
  | 'thumbnails'
  | 'private_upload'
  | 'distribution';

export type ProductionGateStatus = 'pending' | 'ready' | 'approved';

export const PRODUCTION_GATES: ReadonlyArray<{
  key: ProductionGateKey;
  label: string;
  signoff: boolean;
}> = [
  { key: 'board', label: 'Topic board', signoff: true },
  { key: 'grade_asr', label: 'Grade & ASR', signoff: false },
  { key: 'recap', label: 'Recap plan & cut', signoff: true },
  { key: 'sample_short', label: 'Sample Short & batch', signoff: true },
  { key: 'thumbnails', label: 'Thumbnails & covers', signoff: true },
  { key: 'private_upload', label: 'Private uploads', signoff: true },
  { key: 'distribution', label: 'Social distribution', signoff: false },
];

export type LiveMarkerKind = 'short' | 'quote' | 'chapter' | 'cut';

export interface LiveMarker {
  createdAt: string;
  elapsedSeconds: number;
  id: string;
  kind: LiveMarkerKind;
  note: string;
}

export interface HostVerdict {
  mitchell: string;
  segment: string;
  vincent: string;
}

export interface EpisodePreflight {
  coldOpenHook: string;
  nextEpisodeTease?: string;
  proofAsset?: string;
  seriesTemplate?: SeriesTemplateId | '';
  shortHooks?: PlannedShortHook[];
  titlePromise: string;
  verdicts: HostVerdict[];
}

const VALID_SERIES_TEMPLATES = new Set<string>(
  SERIES_TEMPLATES.map((t) => t.id),
);

export function defaultShortHooks(): PlannedShortHook[] {
  return [
    { hook: '', targetSeconds: 30, toolName: '' },
    { hook: '', targetSeconds: 30, toolName: '' },
    { hook: '', targetSeconds: 30, toolName: '' },
  ];
}

export interface EpisodeProductionState {
  date: string;
  gates: Record<ProductionGateKey, ProductionGateStatus>;
  markers: LiveMarker[];
  preflight: EpisodePreflight;
  updatedAt: string | null;
}

export function emptyProductionState(date: string): EpisodeProductionState {
  return {
    date,
    gates: {
      board: 'pending',
      distribution: 'pending',
      grade_asr: 'pending',
      private_upload: 'pending',
      recap: 'pending',
      sample_short: 'pending',
      thumbnails: 'pending',
    },
    markers: [],
    preflight: {
      coldOpenHook: '',
      nextEpisodeTease: '',
      proofAsset: '',
      seriesTemplate: '',
      shortHooks: defaultShortHooks(),
      titlePromise: '',
      verdicts: [],
    },
    updatedAt: null,
  };
}

const VALID_GATE_STATUS = new Set<ProductionGateStatus>([
  'pending',
  'ready',
  'approved',
]);
const VALID_MARKER_KIND = new Set<LiveMarkerKind>([
  'short',
  'quote',
  'chapter',
  'cut',
]);

export interface EpisodeProductionPatch {
  gates?: Partial<Record<ProductionGateKey, ProductionGateStatus>>;
  markers?: LiveMarker[];
  preflight?: Partial<EpisodePreflight>;
}

export function mergeProductionState(
  base: EpisodeProductionState,
  patch: EpisodeProductionPatch,
  nowIso: string = new Date().toISOString(),
): EpisodeProductionState {
  const gates = { ...base.gates };
  if (patch.gates) {
    for (const { key } of PRODUCTION_GATES) {
      const value = patch.gates[key];
      if (value && VALID_GATE_STATUS.has(value)) gates[key] = value;
    }
  }

  const markers = Array.isArray(patch.markers)
    ? patch.markers
        .filter(
          (m): m is LiveMarker =>
            Boolean(m) &&
            typeof m.id === 'string' &&
            typeof m.elapsedSeconds === 'number' &&
            Number.isFinite(m.elapsedSeconds) &&
            m.elapsedSeconds >= 0 &&
            typeof m.note === 'string' &&
            VALID_MARKER_KIND.has(m.kind),
        )
        .map((m) => ({
          createdAt: typeof m.createdAt === 'string' ? m.createdAt : nowIso,
          elapsedSeconds: Math.round(m.elapsedSeconds),
          id: m.id.slice(0, 64),
          kind: m.kind,
          note: m.note.trim().slice(0, 200),
        }))
        .sort((a, b) => a.elapsedSeconds - b.elapsedSeconds)
    : base.markers;

  const preflight: EpisodePreflight = patch.preflight
    ? {
        coldOpenHook:
          typeof patch.preflight.coldOpenHook === 'string'
            ? patch.preflight.coldOpenHook.slice(0, 300)
            : base.preflight.coldOpenHook,
        nextEpisodeTease:
          typeof patch.preflight.nextEpisodeTease === 'string'
            ? patch.preflight.nextEpisodeTease.slice(0, 200)
            : (base.preflight.nextEpisodeTease ?? ''),
        proofAsset:
          typeof patch.preflight.proofAsset === 'string'
            ? patch.preflight.proofAsset.slice(0, 300)
            : (base.preflight.proofAsset ?? ''),
        seriesTemplate:
          typeof patch.preflight.seriesTemplate === 'string' &&
          (patch.preflight.seriesTemplate === '' ||
            VALID_SERIES_TEMPLATES.has(patch.preflight.seriesTemplate))
            ? (patch.preflight.seriesTemplate as SeriesTemplateId | '')
            : (base.preflight.seriesTemplate ?? ''),
        shortHooks: Array.isArray(patch.preflight.shortHooks)
          ? patch.preflight.shortHooks.slice(0, 5).map((item) => ({
              hook:
                typeof item?.hook === 'string' ? item.hook.slice(0, 160) : '',
              targetSeconds:
                typeof item?.targetSeconds === 'number' &&
                Number.isFinite(item.targetSeconds)
                  ? Math.max(5, Math.min(90, Math.round(item.targetSeconds)))
                  : 30,
              toolName:
                typeof item?.toolName === 'string'
                  ? item.toolName.slice(0, 60)
                  : '',
            }))
          : (base.preflight.shortHooks ?? defaultShortHooks()),
        titlePromise:
          typeof patch.preflight.titlePromise === 'string'
            ? patch.preflight.titlePromise.slice(0, 200)
            : base.preflight.titlePromise,
        verdicts: Array.isArray(patch.preflight.verdicts)
          ? patch.preflight.verdicts
              .filter(
                (v): v is HostVerdict =>
                  Boolean(v) && typeof v.segment === 'string',
              )
              .map((v) => ({
                mitchell:
                  typeof v.mitchell === 'string'
                    ? v.mitchell.slice(0, 240)
                    : '',
                segment: v.segment.slice(0, 140),
                vincent:
                  typeof v.vincent === 'string' ? v.vincent.slice(0, 240) : '',
              }))
          : base.preflight.verdicts,
      }
    : base.preflight;

  return {
    date: base.date,
    gates,
    markers,
    preflight,
    updatedAt: nowIso,
  };
}

export function formatElapsed(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Formats live markers into a take-picker seed JSON (`editing/scripts/takes/`)
 * with a default [-10s, +55s] window around each Short marker.
 */
export function markersToTakesExport(markers: readonly LiveMarker[]) {
  return markers.map((marker) => ({
    clock: formatElapsed(marker.elapsedSeconds),
    endSeconds: marker.elapsedSeconds + (marker.kind === 'short' ? 55 : 15),
    kind: marker.kind,
    note: marker.note,
    startSeconds: Math.max(0, marker.elapsedSeconds - 10),
  }));
}
