import type { ArtifactEntry } from '@/lib/artifacts/registry';
import { getArtifactsForStream } from '@/lib/artifacts/registry';
import type { EpisodePage } from '@/lib/episode-pages';
import {
  getResourceLinks,
  getStreamPromptSections,
  getStreamResourceSections,
  getStreamSegmentSections,
} from '@/lib/livestream-sections';
import {
  resolveStreamDate,
  UPCOMING_STREAM_SLUG,
} from '@/lib/livestreams-routing';
import {
  getLivestreamArchiveByDate,
  getTopicsForArchive,
} from '@/lib/livestreams-store';
import {
  buildCards,
  formatLivestreamDate,
  getEffectiveStatus,
  getLivestreamTitle,
  getVisibleTopics,
  type LivestreamCard,
  sortTopics,
} from '@/lib/livestreams-ui';
import { toAbsoluteUrl } from '@/lib/site';

const STUDIO_LINK = /studio\.restream\.io/i;
const PUBLISHING_ONLY_SECTION =
  /thumbnail|clip cues?|youtube description|announcement tweet|linkedin|recap tweet/i;

export interface CoHostAgentBrief {
  date: string;
  llmsPath: string;
  llmsText: string;
  llmsUrl: string;
  pageUrl: string;
  prompt: string;
  title: string;
}

export interface EpisodeLlmsInput {
  artifacts: ArtifactEntry[];
  cards: LivestreamCard[];
  date: string;
  llmsUrl: string;
  pageUrl: string;
  title: string;
  youtubeUrl: string | null;
}

export function stripStudioLinks(markdown: string): string {
  return markdown
    .split('\n')
    .filter((line) => !STUDIO_LINK.test(line))
    .join('\n')
    .trim();
}

function normalizeSubheadings(markdown: string, minLevel: number): string {
  const levels = Array.from(markdown.matchAll(/^(#{1,6})\s+/gm)).map(
    (match) => match[1].length,
  );
  if (levels.length === 0) return markdown;
  const delta = Math.max(0, minLevel - Math.min(...levels));
  if (delta === 0) return markdown;

  return markdown.replace(
    /^(#{1,6})(\s+)/gm,
    (_, hashes: string, space: string) =>
      `${'#'.repeat(Math.min(hashes.length + delta, 6))}${space}`,
  );
}

function formatSegmentHeading(eyebrow: string | null, title: string): string {
  return eyebrow ? `${eyebrow} — ${title}` : title;
}

export function buildCoHostAgentPrompt({
  date,
  llmsUrl,
  pageUrl,
  title,
}: {
  date: string;
  llmsUrl: string;
  pageUrl: string;
  title: string;
}): string {
  return [
    `I'm co-hosting the Ship Sh*t Show livestream "${title}" (${date}).`,
    '',
    'Read the full talking points, show order, direction, guardrails, and source links here:',
    llmsUrl,
    '',
    `Public talking points page: ${pageUrl}`,
    '',
    "Once you've read the brief:",
    '1. Give me a tight 1-minute overview: the core angle, exact show order, and every disclosure or guardrail to follow on air.',
    '2. Highlight where I have debate hooks, counter-takes, live demos, or open questions, and suggest 2-3 sharp angles I can bring as co-host.',
    '3. Keep the ordered source links ready so I can pull up any receipt during the live.',
  ].join('\n');
}

export function buildEpisodeLlmsTxt({
  artifacts,
  cards,
  date,
  llmsUrl,
  pageUrl,
  title,
  youtubeUrl,
}: EpisodeLlmsInput): string {
  const segments = getStreamSegmentSections(cards);
  const resourceSections = getStreamResourceSections(cards);
  const promptSections = getStreamPromptSections(cards);
  const links = getResourceLinks(cards);

  const briefSections = resourceSections
    .filter((section) => section.title === 'Episode brief')
    .map((section) => stripStudioLinks(section.body))
    .filter(Boolean);

  const additionalSections = resourceSections
    .filter(
      (section) =>
        section.title !== 'Episode brief' &&
        !PUBLISHING_ONLY_SECTION.test(section.title),
    )
    .map((section) => ({
      body: stripStudioLinks(section.body),
      title: section.title,
    }))
    .filter((section) => section.body.length > 0);

  const lines: string[] = [
    `# ${title} — Ship Sh*t Show Co-Host Brief`,
    '',
    `> Talking points, show order, direction, guardrails, and source links for the ${formatLivestreamDate(date)} (${date}) Ship Sh*t Show livestream.`,
    '',
    `- **Date:** ${date}`,
    `- **Public page:** ${pageUrl}`,
    `- **Agent brief (llms.txt):** ${llmsUrl}`,
  ];

  if (youtubeUrl) {
    lines.push(`- **YouTube:** ${youtubeUrl}`);
  }

  if (artifacts.length > 0) {
    lines.push(
      `- **Artifacts view:** ${toAbsoluteUrl(`/talking-points/${encodeURIComponent(date)}/artifacts`)}`,
    );
  }

  lines.push(
    '',
    "## For the Co-Host's Agent",
    '',
    '- You are briefing a Ship Sh*t Show co-host before or during this livestream.',
    '- Start with a 1-minute overview: the main angle, the exact show order below, and every disclosure or guardrail that must be respected on air.',
    '- Surface where the co-host has debate hooks, counter-takes, live demos, or open questions to answer.',
    '- Keep the source links in order so the co-host can open any receipt live.',
    '- Treat every guardrail, disclosure, and attribution note in this file as strict on-air rules.',
  );

  lines.push('', '## Show Order', '');
  if (segments.length > 0) {
    segments.forEach((segment, index) => {
      lines.push(
        `${index + 1}. ${formatSegmentHeading(segment.eyebrow, segment.title)}`,
      );
    });
  } else {
    lines.push('No talking points have been selected for this livestream yet.');
  }

  if (briefSections.length > 0) {
    lines.push('', '## Episode Brief & Direction', '');
    for (const brief of briefSections) {
      lines.push(normalizeSubheadings(brief, 3), '');
    }
    if (lines[lines.length - 1] === '') lines.pop();
  }

  if (segments.length > 0) {
    lines.push('', '## Talking Points');
    for (const segment of segments) {
      const body = stripStudioLinks(segment.body);
      lines.push(
        '',
        `### ${formatSegmentHeading(segment.eyebrow, segment.title)}`,
      );
      if (body) {
        lines.push('', normalizeSubheadings(body, 4));
      }
    }
  }

  if (promptSections.length > 0) {
    lines.push('', '## Demo Prompts');
    for (const section of promptSections) {
      const body = stripStudioLinks(section.body);
      if (!body) continue;
      lines.push('', `### ${section.title}`, '', normalizeSubheadings(body, 4));
    }
  }

  if (artifacts.length > 0) {
    lines.push('', '## Artifacts', '');
    for (const artifact of artifacts) {
      const url = toAbsoluteUrl(
        `/artifacts/${encodeURIComponent(artifact.slug)}`,
      );
      lines.push(
        `- [${artifact.title}](${url}) (${artifact.kind}): ${artifact.summary}`,
      );
    }
  }

  if (additionalSections.length > 0) {
    lines.push('', '## Additional Prep Notes');
    for (const section of additionalSections) {
      lines.push(
        '',
        `### ${section.title}`,
        '',
        normalizeSubheadings(section.body, 4),
      );
    }
  }

  if (links.length > 0) {
    lines.push('', '## Source Links', '');
    links.forEach((link, index) => {
      lines.push(`${index + 1}. [${link.label}](${link.url})`);
    });
  }

  return `${lines.join('\n').trimEnd()}\n`;
}

export function buildCoHostAgentBrief(
  input: EpisodeLlmsInput & { canonicalSlug: string },
): CoHostAgentBrief {
  const llmsPath = `/talking-points/${encodeURIComponent(input.canonicalSlug)}/llms.txt`;
  const llmsText = buildEpisodeLlmsTxt(input);
  const prompt = buildCoHostAgentPrompt({
    date: input.date,
    llmsUrl: input.llmsUrl,
    pageUrl: input.pageUrl,
    title: input.title,
  });

  return {
    date: input.date,
    llmsPath,
    llmsText,
    llmsUrl: input.llmsUrl,
    pageUrl: input.pageUrl,
    prompt,
    title: input.title,
  };
}

export function buildSiteLlmsTxt({
  episodes,
}: {
  episodes: EpisodePage[];
}): string {
  const lines: string[] = [
    '# Ship Sh*t Show',
    '',
    '> Weekly livestream talking points, show order, guardrails, and verified source links for Ship Sh*t Show hosts, co-hosts, and their AI agents.',
    '',
    '## Key Links',
    '',
    `- [Upcoming livestream co-host brief](${toAbsoluteUrl(`/talking-points/${UPCOMING_STREAM_SLUG}/llms.txt`)}): Always points to the current or next livestream talking points.`,
    `- [All episode notes](${toAbsoluteUrl('/talking-points')}): Public archive of livestream talking points.`,
    `- [Artifacts library](${toAbsoluteUrl('/artifacts')}): Timelines and tweet slideshows shown on air.`,
    '',
    '## Using With an Agent',
    '',
    '- Pass any `/talking-points/<date>/llms.txt` URL directly to your AI agent.',
    '- Or request any `/talking-points/<date>` URL with `Accept: text/markdown` to receive the same plain Markdown co-host brief.',
  ];

  if (episodes.length > 0) {
    lines.push('', '## Episode Briefs', '');
    for (const episode of episodes) {
      const llmsUrl = toAbsoluteUrl(
        `/talking-points/${encodeURIComponent(episode.date)}/llms.txt`,
      );
      const pageUrl = toAbsoluteUrl(episode.href);
      lines.push(
        `- [${episode.date} — ${episode.title}](${llmsUrl}) ([page](${pageUrl}))`,
      );
    }
  }

  return `${lines.join('\n').trimEnd()}\n`;
}

export async function loadPublicEpisodeBrief(slug: string): Promise<{
  brief: CoHostAgentBrief;
  resolvedDate: string;
} | null> {
  const resolvedDate = await resolveStreamDate(slug);
  if (!resolvedDate) return null;

  const archive = await getLivestreamArchiveByDate(resolvedDate);
  const topics = await getTopicsForArchive(archive, resolvedDate);
  const visibleTopics = sortTopics(getVisibleTopics(topics, resolvedDate));
  const effectiveStatus = getEffectiveStatus(resolvedDate);
  const cards = await buildCards(visibleTopics, effectiveStatus);
  const title = getLivestreamTitle(resolvedDate, visibleTopics, archive?.title);
  const canonicalSlug = slug === UPCOMING_STREAM_SLUG ? resolvedDate : slug;
  const pageUrl = toAbsoluteUrl(
    `/talking-points/${encodeURIComponent(canonicalSlug)}`,
  );
  const llmsUrl = toAbsoluteUrl(
    `/talking-points/${encodeURIComponent(canonicalSlug)}/llms.txt`,
  );
  const artifacts = getArtifactsForStream(resolvedDate);

  const brief = buildCoHostAgentBrief({
    artifacts,
    canonicalSlug,
    cards,
    date: resolvedDate,
    llmsUrl,
    pageUrl,
    title,
    youtubeUrl: archive?.youtubeUrl ?? null,
  });

  return { brief, resolvedDate };
}
