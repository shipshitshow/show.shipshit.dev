/**
 * Shared shape of a timeline artifact: dated events, each with a track, a
 * check status and its sources. A timeline page renders one TimelineDoc.
 */

/**
 * How far a claim was checked when the timeline was compiled.
 * - confirmed: stated in the vendor or project's own notice.
 * - reported: from a news or security-firm page, not checked against a
 *   primary source.
 * - unverified: seen only in a search snippet or an aggregator, or the
 *   sources disagree.
 */
export type TimelineStatus = 'confirmed' | 'reported' | 'unverified';

export type SourceKind = 'news' | 'vendor' | 'x';

export interface TimelineSource {
  kind: SourceKind;
  label: string;
  url: string;
}

export interface TimelineEvent<Track extends string = string> {
  body: string;
  /** Sort key, `YYYY-MM-DD`. */
  date: string;
  dateLabel: string;
  id: string;
  sources: TimelineSource[];
  status: TimelineStatus;
  subLabel: string;
  title: string;
  track: Track;
}

export interface CveEntry {
  id: string;
  score: string;
  state: string;
  summary: string;
  unverified?: boolean;
}

export interface TimelineDoc<Track extends string = string> {
  /** Shown above the heading, e.g. "Compiled 2 Nov 2026". */
  compiledLabel: string;
  cves?: CveEntry[];
  events: TimelineEvent<Track>[];
  heading: string;
  intro: string;
  openQuestions?: string[];
  /** Slug of the tweet slideshow that goes with this timeline. */
  slideshowSlug?: string;
  /** Filter order and labels for the tracks. */
  tracks: Record<Track, string>;
}

export const STATUS_LABELS: Record<TimelineStatus, string> = {
  confirmed: 'Confirmed',
  reported: 'Reported',
  unverified: 'Unverified',
};

export const STATUS_HELP: Record<TimelineStatus, string> = {
  confirmed: "Stated in the vendor or project's own notice.",
  reported:
    'From a news or security-firm page. Not checked against a primary source.',
  unverified:
    'Seen only in a search snippet or an aggregator, or the sources disagree.',
};
