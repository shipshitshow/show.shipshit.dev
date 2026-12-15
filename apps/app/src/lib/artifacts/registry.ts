/**
 * The artifacts library: assets made to be shown during a livestream. Every
 * entry has a public page at `/artifacts/<slug>`.
 */
export type ArtifactKind = 'timeline' | 'tweets';

export interface ArtifactEntry {
  kind: ArtifactKind;
  slug: string;
  /** Livestream dates (`YYYY-MM-DD`) this artifact is shown on. */
  streams: string[];
  summary: string;
  title: string;
  /** Last content check, `YYYY-MM-DD`. */
  updated: string;
}

export const ARTIFACTS: ArtifactEntry[] = [
  {
    kind: 'timeline',
    slug: 'agent-security-timeline',
    streams: ['2026-11-03'],
    summary:
      'PHP2Shell, the trojanized Claude Code extension on Cursor and the AI-agent intrusions around them, in date order. Every entry shows its sources and how far they were checked.',
    title: 'Bot Swarm Timeline',
    updated: '2026-11-02',
  },
  {
    kind: 'tweets',
    slug: 'agent-security-tweets',
    streams: ['2026-11-03'],
    summary:
      'The X posts behind the timeline, as a full-screen slideshow: the PHP2Shell disclosure and the Cursor extension incident.',
    title: 'Bot Swarm Tweets',
    updated: '2026-11-02',
  },
  {
    kind: 'tweets',
    slug: 'vibe-editing-tweets',
    streams: ['2026-11-10'],
    summary:
      'The X posts for "Is Video Editing Dead?" as a full-screen slideshow: ForwardEditor on editing with Opus, Fable 5.2 demos, and what a high-end AI video costs.',
    title: 'Vibe Editing Tweets',
    updated: '2026-11-10',
  },
  {
    kind: 'tweets',
    slug: 'timeline-dead-tweets',
    streams: ['2026-11-17'],
    summary:
      'The X posts for "Is Video Editing the Old Way Gone Forever?" as a full-screen slideshow: two ForwardEditor posts, the Higgsfield contest post and a video-skill benchmark post.',
    title: 'Is The Timeline Dead Tweets',
    updated: '2026-11-17',
  },
  {
    kind: 'tweets',
    slug: 'model-showdown-tweets',
    streams: ['2026-11-24'],
    summary:
      'The X posts for "Fable 5.2 vs GPT-6.2 vs Gemini 4 Neon" as a full-screen slideshow: Signal65 on Fable, Peter Yang and Chubby on Neon, Theo, Dan Shipper and Artificial Analysis on GPT-6.2.',
    title: 'Model Showdown Tweets',
    updated: '2026-11-23',
  },
  {
    kind: 'tweets',
    slug: 'encryption-tweets',
    streams: ['2026-12-08'],
    summary:
      'The seven X posts that built "Did AI Just Break Encryption?", in the order they were posted: the NSA statement, the panic, the backdoor claim, the clearance rumour and the NYT elliptic-curve report, each with our read.',
    title: 'AI vs Encryption Tweets',
    updated: '2026-12-08',
  },
  {
    kind: 'timeline',
    slug: 'rewind-2026-timeline',
    streams: ['2026-12-15'],
    summary:
      'The AI milestones of 2026 in date order: agents, the SpaceX, Cursor and Anthropic money, Black October, the encryption scare and xQc. Every entry shows its sources and how far they were checked.',
    title: '2026 Rewind Timeline',
    updated: '2026-12-15',
  },
  {
    kind: 'tweets',
    slug: 'rewind-2026-tweets',
    streams: ['2026-12-15'],
    summary:
      'The original posts behind the 2026 rewind, in date order: Cowork, the Codex app, Cursor 3, Glasswing, DeepSeek V4, the SpaceX IPO and Cursor deal, the sandbox escape, GPT-6 Astra, Scion, the Anthropic IPO, GPT-6.3 Astra and xQc.',
    title: '2026 Rewind Tweets',
    updated: '2026-12-15',
  },
];

export function getArtifact(slug: string): ArtifactEntry | undefined {
  return ARTIFACTS.find((artifact) => artifact.slug === slug);
}

export function getArtifactsForStream(date: string): ArtifactEntry[] {
  return ARTIFACTS.filter((artifact) => artifact.streams.includes(date));
}
