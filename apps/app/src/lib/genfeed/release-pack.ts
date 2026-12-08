/**
 * Generates vault-compliant multi-surface distribution drafts for an episode
 * (`vault/production/publishing.md` & `machines-and-access.md`):
 * - YouTube description = LinkedIn episode post (Dec 3 decision)
 * - X launch take with YouTube link in first reply
 * - Per-Short LinkedIn posts (UTM link in first comment) + Instagram Reels
 *   (3–5 word Title Case hook + 3 hashtags, link in bio)
 * - Staggered release schedule (5pm main video, Shorts every 4h from 4pm CET)
 */
import { buildDateEpisodeCampaign, buildUtmUrl } from '@/lib/utm';

export type ReleaseSurface = 'linkedin' | 'instagram' | 'x';

export interface ReleaseDraftItem {
  aiGenerated: false;
  firstComment?: string;
  id: string;
  idempotencyKey: string;
  platform: ReleaseSurface;
  suggestedSlot: string;
  text: string;
  title: string;
}

export interface EpisodeReleasePack {
  campaign: string;
  date: string;
  items: ReleaseDraftItem[];
  youtubeUrl: string | null;
}

function toShortTitleCase(raw: string): string {
  const words = raw
    .replace(/[#*_`]/g, '')
    .trim()
    .split(/\s+/)
    .slice(0, 5);
  return words
    .map((word) =>
      word.length > 0 ? word[0].toUpperCase() + word.slice(1) : word,
    )
    .join(' ');
}

function addHoursIso(
  date: string,
  hourUtc: number,
  offsetHours: number,
): string {
  const base = new Date(`${date}T${String(hourUtc).padStart(2, '0')}:00:00Z`);
  base.setUTCHours(base.getUTCHours() + offsetHours);
  return base.toISOString();
}

export function buildEpisodeReleasePack({
  announcementTweet,
  campaign: explicitCampaign,
  date,
  episodeTitle,
  shortTitles = [],
  topicTitles = [],
  youtubeUrl,
}: {
  announcementTweet?: string | null;
  campaign?: string | null;
  date: string;
  episodeTitle: string;
  shortTitles?: string[];
  topicTitles?: string[];
  youtubeUrl?: string | null;
}): EpisodeReleasePack {
  const campaign =
    explicitCampaign ||
    buildDateEpisodeCampaign(date, episodeTitle) ||
    `ep-${date.replaceAll('-', '').slice(2)}-episode`;

  const episodeLink =
    youtubeUrl ?? `https://show.shipshit.dev/talking-points/${date}`;
  const linkedinLink =
    buildUtmUrl(episodeLink, { campaign, source: 'linkedin' }) ?? episodeLink;
  const xLink =
    buildUtmUrl(episodeLink, { campaign, source: 'x' }) ?? episodeLink;

  const bullets =
    topicTitles.length > 0
      ? topicTitles
          .slice(0, 4)
          .map((t) => `- ${t}`)
          .join('\n')
      : `- ${episodeTitle}`;

  // 1. LinkedIn Episode Post (= YouTube description contract)
  const linkedinEpisodeText = [
    episodeTitle,
    '',
    'How are you actually using this inside your business today?',
    '',
    "We're discussing...",
    bullets,
    '',
    'Bring your questions to the chat.',
    '',
    '#AI #Startups #Founders',
  ].join('\n');

  // 2. X Launch Take (sharp take, link goes in first reply per vault rule)
  const xLaunchText =
    announcementTweet?.trim() ||
    [
      episodeTitle,
      '',
      'Two founders comparing real production notes — no hype, no benchmarks.',
      '',
      '#AI #BuildInPublic #Founders',
    ].join('\n');

  const items: ReleaseDraftItem[] = [
    {
      aiGenerated: false,
      firstComment: linkedinLink,
      id: `${date}-linkedin-episode`,
      idempotencyKey: `sss:${date}:linkedin:episode:v1`,
      platform: 'linkedin',
      suggestedSlot: addHoursIso(date, 16, 0), // 17:00 CET
      text: linkedinEpisodeText,
      title: episodeTitle,
    },
    {
      aiGenerated: false,
      firstComment: xLink,
      id: `${date}-x-episode`,
      idempotencyKey: `sss:${date}:x:episode:v1`,
      platform: 'x',
      suggestedSlot: addHoursIso(date, 16, 0),
      text: xLaunchText,
      title: episodeTitle,
    },
  ];

  // 3. Per-Short LinkedIn + Instagram Reel drafts staggered every 4 hours
  const shorts = shortTitles.length > 0 ? shortTitles : topicTitles.slice(0, 3);
  shorts.slice(0, 5).forEach((rawTitle, index) => {
    const slotNum = index + 1;
    const shortTitle = toShortTitleCase(rawTitle);
    const utmWithContent = `${linkedinLink}${linkedinLink.includes('?') ? '&' : '?'}utm_content=short-0${slotNum}`;
    const slotTime = addHoursIso(date, 15, index * 4); // 16:00 CET + 4h intervals

    items.push({
      aiGenerated: false,
      firstComment: utmWithContent,
      id: `${date}-linkedin-short-${slotNum}`,
      idempotencyKey: `sss:${date}:linkedin:short-${slotNum}:v1`,
      platform: 'linkedin',
      suggestedSlot: slotTime,
      text: [
        shortTitle,
        '',
        'One founder take from this week’s episode. What would you do differently?',
        '',
        '#AI #Startups',
      ].join('\n'),
      title: shortTitle,
    });

    items.push({
      aiGenerated: false,
      id: `${date}-instagram-reel-${slotNum}`,
      idempotencyKey: `sss:${date}:instagram:reel-${slotNum}:v1`,
      platform: 'instagram',
      suggestedSlot: slotTime,
      text: `${shortTitle}\n\n#AI #Founders #Startups`,
      title: shortTitle,
    });
  });

  return {
    campaign,
    date,
    items,
    youtubeUrl: youtubeUrl ?? null,
  };
}
