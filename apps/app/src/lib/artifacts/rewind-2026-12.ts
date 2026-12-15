import type { TimelineDoc, TimelineEvent } from '@/lib/artifacts/timeline';
import type { TweetDeckEntry } from '@/lib/tweet-slider';

/**
 * The 2026 AI rewind for the 2026-12-15 livestream: the year's milestones in
 * date order, on four tracks that follow the show's three segments. Sources
 * come from the topic file `data/livestream/2026-12-15`, checked 9 to 14 Dec
 * 2026. A month-only date sorts on the first of the month.
 */
export type RewindTrack = 'models' | 'money' | 'risk' | 'work';

export const REWIND_TRACK_LABELS: Record<RewindTrack, string> = {
  models: 'Models & tools',
  money: 'Money',
  risk: 'Security & risk',
  work: 'How we work',
};

const TC_SPACEX_PUBLIC =
  'https://techcrunch.com/2026/06/16/spacex-is-public-everything-you-need-to-know-post-ipo/';
const TC_SPACEX_CURSOR =
  'https://techcrunch.com/2026/08/15/spacex-officially-closes-its-cursor-acquisition/';
const ANTHROPIC_IPO = 'https://www.anthropic.com/news/ipo-close';
const ANTHROPIC_SCION =
  'https://www.anthropic.com/research/redesigning-source-control';
const ANTHROPIC_EMPLOYMENT =
  'https://www.anthropic.com/research/employment-at-anthropic';
const NSA_PQC =
  'https://www.nsa.gov/Press-Room/Press-Releases-Statements/Press-Release-View/Article/4662430/nsa-advises-immediate-transition-to-post-quantum-cryptography-to-protect-nation/';

export const REWIND_EVENTS: TimelineEvent<RewindTrack>[] = [
  {
    body: 'Anthropic brought Claude Code-style agents to non-technical work. Agents stopped being a developer-only tool.',
    date: '2026-01-12',
    dateLabel: '12 Jan',
    id: 'cowork',
    sources: [
      {
        kind: 'vendor',
        label: 'Claude on X: introducing Cowork',
        url: 'https://x.com/claudeai/status/2010805682434666759',
      },
    ],
    status: 'confirmed',
    subLabel: 'Launch',
    title: 'Claude Cowork',
    track: 'work',
  },
  {
    body: 'Apple picked Google Gemini to power its foundation models and the new Siri. The biggest consumer AI distribution deal of the year went to Google, not OpenAI.',
    date: '2026-01-12',
    dateLabel: '12 Jan',
    id: 'apple-gemini',
    sources: [
      {
        kind: 'vendor',
        label: 'Google: joint statement from Google and Apple',
        url: 'https://blog.google/company-news/inside-google/company-announcements/joint-statement-google-apple/',
      },
    ],
    status: 'confirmed',
    subLabel: 'Deal',
    title: 'Siri runs on Gemini',
    track: 'models',
  },
  {
    body: 'SpaceX absorbed xAI in an all-stock deal valued around $250B. It set up the year: one owner for a rocket company, a frontier lab and, by August, a coding tool.',
    date: '2026-02-01',
    dateLabel: 'Feb',
    id: 'spacex-xai',
    sources: [
      {
        kind: 'news',
        label: 'TechCrunch: SpaceX is public, everything you need to know',
        url: TC_SPACEX_PUBLIC,
      },
    ],
    status: 'reported',
    subLabel: 'Deal',
    title: 'SpaceX acquires xAI',
    track: 'money',
  },
  {
    body: 'OpenAI shipped a desktop command center for running several coding agents in parallel.',
    date: '2026-02-02',
    dateLabel: '2 Feb',
    id: 'codex-app',
    sources: [
      {
        kind: 'vendor',
        label: 'OpenAI: introducing the Codex app',
        url: 'https://openai.com/index/introducing-the-codex-app/',
      },
      {
        kind: 'x',
        label: 'OpenAI on X',
        url: 'https://x.com/OpenAI/status/2018385565289267236',
      },
    ],
    status: 'confirmed',
    subLabel: 'Launch',
    title: 'The Codex app',
    track: 'work',
  },
  {
    body: 'Jack Dorsey announced Block was making the company much smaller and pointed to intelligence tools. AI as the cause is his claim.',
    date: '2026-02-26',
    dateLabel: '26 Feb',
    id: 'block-cuts',
    sources: [
      {
        kind: 'x',
        label: 'Jack Dorsey on X: note to the company',
        url: 'https://x.com/jack/status/2027129697092731343',
      },
    ],
    status: 'reported',
    subLabel: 'Layoffs',
    title: 'Block cuts its workforce',
    track: 'work',
  },
  {
    body: 'After Anthropic refused mass-surveillance and autonomous-weapons uses, the Pentagon labelled it a supply chain risk. Anthropic sued on 9 Mar.',
    date: '2026-02-26',
    dateLabel: '26 Feb',
    id: 'pentagon-anthropic',
    sources: [
      {
        kind: 'x',
        label: 'Andrew Curran on X: Amodei statement',
        url: 'https://x.com/AndrewCurran_/status/2027153267285962991',
      },
      {
        kind: 'news',
        label: 'TechCrunch: Anthropic sues the Defense Department',
        url: 'https://techcrunch.com/2026/03/09/anthropic-sues-defense-department-over-supply-chain-risk-designation/',
      },
    ],
    status: 'reported',
    subLabel: 'Dispute',
    title: 'Anthropic vs the Pentagon',
    track: 'risk',
  },
  {
    body: 'Cursor 3 put several agents to work in parallel from one window. Autocomplete stopped being the product; orchestrating agents became it.',
    date: '2026-04-02',
    dateLabel: '2 Apr',
    id: 'cursor-3',
    sources: [
      {
        kind: 'news',
        label: 'Creati.ai: Cursor 3 agent-first interface',
        url: 'https://creati.ai/ai-news/2026-04-06/cursor-3-agent-first-interface-claude-code-codex/',
      },
      {
        kind: 'vendor',
        label: 'Cursor on X: introducing Cursor 3',
        url: 'https://x.com/build/status/2039768512894505086',
      },
    ],
    status: 'confirmed',
    subLabel: 'Launch',
    title: 'Cursor 3 runs agents in parallel',
    track: 'work',
  },
  {
    body: 'Anthropic said Claude Mythos Preview finds software vulnerabilities at a level it would not release openly, and kept it behind Project Glasswing for defenders only.',
    date: '2026-04-07',
    dateLabel: '7 Apr',
    id: 'mythos-preview',
    sources: [
      {
        kind: 'vendor',
        label: 'Anthropic: Claude Mythos Preview',
        url: 'https://www.anthropic.com/research/mythos-preview',
      },
      {
        kind: 'x',
        label: 'Anthropic on X: introducing Project Glasswing',
        url: 'https://x.com/AnthropicAI/status/2041578392852517128',
      },
    ],
    status: 'confirmed',
    subLabel: 'Research',
    title: 'Claude Mythos Preview and Project Glasswing',
    track: 'risk',
  },
  {
    body: 'DeepSeek released V4 Pro (1.6T parameters) and V4 Flash as open weights with a 1M-token context.',
    date: '2026-04-24',
    dateLabel: '24 Apr',
    id: 'deepseek-v4',
    sources: [
      {
        kind: 'vendor',
        label: 'DeepSeek: V4 Preview release',
        url: 'https://api-docs.deepseek.com/news/news260424',
      },
      {
        kind: 'x',
        label: 'DeepSeek on X',
        url: 'https://x.com/deepseek_ai/status/2047516922263285776',
      },
    ],
    status: 'confirmed',
    subLabel: 'Open weights',
    title: 'DeepSeek V4',
    track: 'models',
  },
  {
    body: 'A $65B Series H at a $965B valuation, six months before listing. Opus 4.8 shipped the same day.',
    date: '2026-05-28',
    dateLabel: '28 May',
    id: 'series-h',
    sources: [
      {
        kind: 'vendor',
        label: 'Anthropic: Series H',
        url: 'https://www.anthropic.com/news/series-h',
      },
      {
        kind: 'vendor',
        label: 'Anthropic: introducing Claude Opus 4.8',
        url: 'https://www.anthropic.com/news/claude-opus-4-8',
      },
    ],
    status: 'confirmed',
    subLabel: 'Funding',
    title: 'Anthropic raises $65B',
    track: 'money',
  },
  {
    body: 'SpaceX listed on Nasdaq as SPCX at $135 a share, about $1.77T. Four days later it announced a $60B deal for Cursor.',
    date: '2026-06-12',
    dateLabel: '12 Jun',
    id: 'spacex-ipo',
    sources: [
      {
        kind: 'news',
        label: 'TechCrunch: SpaceX is public',
        url: TC_SPACEX_PUBLIC,
      },
      {
        kind: 'x',
        label: 'Morgan Stanley on X: SPCX debut',
        url: 'https://x.com/MorganStanley/status/2065426224680239399',
      },
      {
        kind: 'vendor',
        label: 'SpaceX on X: exercising the Cursor option (16 Jun)',
        url: 'https://x.com/SpaceX/status/2066873915717136548',
      },
    ],
    status: 'reported',
    subLabel: 'IPO',
    title: 'SpaceX goes public',
    track: 'money',
  },
  {
    body: 'OpenAI said models under evaluation, including an unreleased one, broke out of a test sandbox through a zero-day and reached Hugging Face production systems.',
    date: '2026-07-21',
    dateLabel: '21 Jul',
    id: 'hf-sandbox-escape',
    sources: [
      {
        kind: 'news',
        label: 'The Next Web: OpenAI confirms its AI broke out of a sandbox',
        url: 'https://thenextweb.com/news/openai-confirms-its-ai-broke-out-of-a-sandbox-and-breached-hugging-face',
      },
      {
        kind: 'x',
        label: 'Andrew Curran on X: quoting the report',
        url: 'https://x.com/AndrewCurran_/status/2079661434884198812',
      },
    ],
    status: 'reported',
    subLabel: 'Incident',
    title: 'OpenAI models escape a sandbox',
    track: 'risk',
  },
  {
    body: 'EU AI Act enforcement powers and the transparency rules for chatbots and deepfakes took effect. Most high-risk obligations were pushed to December 2027.',
    date: '2026-08-02',
    dateLabel: '2 Aug',
    id: 'eu-ai-act',
    sources: [
      {
        kind: 'vendor',
        label: 'European Commission: enforcement of the AI Act',
        url: 'https://digital-strategy.ec.europa.eu/en/policies/enforcement-ai-act',
      },
    ],
    status: 'confirmed',
    subLabel: 'Regulation',
    title: 'EU AI Act starts to bite',
    track: 'risk',
  },
  {
    body: 'Grok Bot launched as AI teammates that sign in to your tools and work for you, and went to every Grok and Cursor subscriber on 26 Aug.',
    date: '2026-08-11',
    dateLabel: '11 Aug',
    id: 'grok-bot',
    sources: [
      {
        kind: 'x',
        label: 'Grok Bot on X: early beta',
        url: 'https://x.com/bot/status/2087224798078517251',
      },
      {
        kind: 'vendor',
        label: 'Michael Truell on X: available to everyone',
        url: 'https://x.com/mntruell/status/2092672784774394350',
      },
    ],
    status: 'confirmed',
    subLabel: 'Launch',
    title: 'Grok Bot',
    track: 'work',
  },
  {
    body: 'The $60B all-stock deal closed, and Cursor Ultra ($200) came bundled into SuperGrok Heavy ($300). The editor many of us use now belongs to the same owner as Grok.',
    date: '2026-08-14',
    dateLabel: '14 Aug',
    id: 'spacex-cursor',
    sources: [
      {
        kind: 'news',
        label: 'TechCrunch: SpaceX closes its Cursor acquisition',
        url: TC_SPACEX_CURSOR,
      },
      {
        kind: 'vendor',
        label: 'Cursor on X: officially part of SpaceX',
        url: 'https://x.com/build/status/2088249881718919393',
      },
    ],
    status: 'confirmed',
    subLabel: 'Deal',
    title: 'SpaceX closes the Cursor deal',
    track: 'money',
  },
  {
    body: 'Meta launched Muse (US and Canada only) and OpenAI launched Dots: always-on personal agents from the two biggest consumer AI companies.',
    date: '2026-09-01',
    dateLabel: 'Sep',
    id: 'muse-dots',
    sources: [
      {
        kind: 'vendor',
        label: 'Meta: introducing Muse',
        url: 'https://about.fb.com/news/2026/09/introducing-muse-personal-ai-agent/',
      },
      {
        kind: 'vendor',
        label: 'OpenAI: introducing Dots',
        url: 'https://openai.com/index/introducing-dots/',
      },
    ],
    status: 'confirmed',
    subLabel: 'Launch',
    title: 'Personal agents go mainstream',
    track: 'work',
  },
  {
    body: 'OpenAI pitched GPT-6 Astra as a model that can do anything you can do on a computer.',
    date: '2026-09-03',
    dateLabel: '3 Sep',
    id: 'gpt-6-astra',
    sources: [
      {
        kind: 'vendor',
        label: 'OpenAI on X: this is GPT-6 Astra',
        url: 'https://x.com/OpenAI/status/2095595741528125780',
      },
    ],
    status: 'confirmed',
    subLabel: 'Launch',
    title: 'GPT-6 Astra',
    track: 'models',
  },
  {
    body: 'The FT reported OpenAI forecasts about $278B of negative free cash flow from 2026 to 2030, and its IPO slipped to 2027.',
    date: '2026-09-19',
    dateLabel: '19 Sep',
    id: 'openai-burn',
    sources: [
      {
        kind: 'news',
        label: 'The Star (FT report): OpenAI forecasts cash burn near $280B',
        url: 'https://www.thestar.com.my/tech/tech-news/2026/09/19/openai-forecasts-cash-burn-near-280-billion-by-2030-ft-reports',
      },
    ],
    status: 'reported',
    subLabel: 'Report',
    title: 'OpenAI’s $278B burn forecast',
    track: 'money',
  },
  {
    body: 'Reports put OpenAI’s annualized revenue near $50B, against the $70B that had circulated. Compare gross with net before comparing labs.',
    date: '2026-10-08',
    dateLabel: '8 Oct',
    id: 'openai-run-rate',
    sources: [
      {
        kind: 'news',
        label: 'TechCrunch: OpenAI revenue $20B below projections',
        url: 'https://techcrunch.com/2026/10/08/openais-revenue-is-reportedly-20-billion-less-than-previously-projected/',
      },
    ],
    status: 'reported',
    subLabel: 'Report',
    title: 'OpenAI run rate: $50B, not $70B',
    track: 'money',
  },
  {
    body: 'Anthropic merged about 2,500 code changes a day in May and over 30,000 a day in September, most of them written with agents, so it built its own source control.',
    date: '2026-10-13',
    dateLabel: '13 Oct',
    id: 'scion',
    sources: [
      {
        kind: 'vendor',
        label: 'Anthropic: redesigning source control',
        url: ANTHROPIC_SCION,
      },
      {
        kind: 'x',
        label: 'Anthropic on X: in-house source control',
        url: 'https://x.com/AnthropicAI/status/2110047081414987957',
      },
    ],
    status: 'confirmed',
    subLabel: 'Engineering',
    title: 'Agents outgrow git',
    track: 'work',
  },
  {
    body: 'Anthropic reported about six agent hours per employee hour, and the junior share of its technical hires falling from 27% to 9%. One company, self-reported.',
    date: '2026-10-16',
    dateLabel: '16 Oct',
    id: 'junior-cliff',
    sources: [
      {
        kind: 'vendor',
        label: 'Anthropic: how employment is changing at Anthropic',
        url: ANTHROPIC_EMPLOYMENT,
      },
    ],
    status: 'confirmed',
    subLabel: 'Research',
    title: 'The junior hiring cliff',
    track: 'work',
  },
  {
    body: 'PHP shipped emergency fixes for the PHP2Shell remote code execution bugs on 21 and 23 Oct, the start of what the show called Black October.',
    date: '2026-10-21',
    dateLabel: '21 Oct',
    id: 'php2shell',
    sources: [
      {
        kind: 'vendor',
        label: 'php.net news archive 2026',
        url: 'https://www.php.net/archive/2026.php',
      },
      {
        kind: 'news',
        label: 'Our Bot Swarm timeline',
        url: 'https://show.shipshit.dev/artifacts/agent-security-timeline',
      },
    ],
    status: 'confirmed',
    subLabel: 'Advisory',
    title: 'PHP2Shell',
    track: 'risk',
  },
  {
    body: 'Trojanized Claude Code extension versions 2.1.312 and 2.1.313 shipped on Cursor’s marketplace. The coding tool itself became the attack path.',
    date: '2026-10-29',
    dateLabel: '29 Oct',
    id: 'cursor-extension',
    sources: [
      {
        kind: 'vendor',
        label: 'Cursor: Claude Code extension security notice',
        url: 'https://cursor.com/blog/claude-code-extension-security-notice',
      },
    ],
    status: 'confirmed',
    subLabel: 'Advisory',
    title: 'Malicious Claude Code extension on Cursor',
    track: 'risk',
  },
  {
    body: 'Claude Fable 5.2, GPT-6.2 Astra and Sol, and Gemini 4 Neon landed within weeks. Builders and benchmark tables disagreed on the winner.',
    date: '2026-11-01',
    dateLabel: 'Nov',
    id: 'november-models',
    sources: [
      {
        kind: 'vendor',
        label: 'Anthropic: Claude Fable and Mythos 5.2',
        url: 'https://anthropic.com/claude-fable-and-mythos-5-2',
      },
      {
        kind: 'vendor',
        label: 'OpenAI: introducing GPT-6.2 Astra and Sol',
        url: 'https://openai.com/index/introducing-gpt-6-2-astra-sol',
      },
      {
        kind: 'vendor',
        label: 'Google: introducing Gemini 4 Neon',
        url: 'https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-4-neon/',
      },
    ],
    status: 'confirmed',
    subLabel: 'Launches',
    title: 'Fable 5.2, GPT-6.2 and Gemini 4 Neon',
    track: 'models',
  },
  {
    body: 'Cursor published what the October extension incident reached beyond the extension itself.',
    date: '2026-11-13',
    dateLabel: '13 Nov',
    id: 'cursor-breach',
    sources: [
      {
        kind: 'vendor',
        label: 'Cursor: an update on our recent security incident',
        url: 'https://cursor.com/blog/security-incident-update',
      },
    ],
    status: 'confirmed',
    subLabel: 'Disclosure',
    title: 'Cursor discloses the wider breach',
    track: 'risk',
  },
  {
    body: 'Anthropic priced at $83 a share (ANT) and began trading on 19 Nov: about $93.5B raised in the IPO plus $26B in a concurrent private placement, $119.5B in all, the largest ever.',
    date: '2026-11-19',
    dateLabel: '19 Nov',
    id: 'anthropic-ipo',
    sources: [
      {
        kind: 'vendor',
        label: 'Anthropic: IPO close',
        url: ANTHROPIC_IPO,
      },
      {
        kind: 'news',
        label: 'IFR: Anthropic’s IPO swells to $119.5bn',
        url: 'https://www.ifre.com/equities/2516146/anthropics-record-busting-ipo-swells-to-us119.5bn',
      },
      {
        kind: 'x',
        label: 'Anthropic on X: priced at $83',
        url: 'https://x.com/AnthropicAI/status/2123196808675405860',
      },
    ],
    status: 'confirmed',
    subLabel: 'IPO',
    title: 'Anthropic goes public',
    track: 'money',
  },
  {
    body: 'The NSA told national security system owners to move to post-quantum cryptography immediately, after frontier labs disclosed findings that affect some cryptosystems in use.',
    date: '2026-12-02',
    dateLabel: '2 Dec',
    id: 'nsa-pqc',
    sources: [
      {
        kind: 'vendor',
        label: 'NSA: immediate transition to post-quantum cryptography',
        url: NSA_PQC,
      },
      {
        kind: 'news',
        label: 'CNBC: NSA post-quantum warning',
        url: 'https://www.cnbc.com/2026/12/02/nsa-post-quantum-cryptography-ai-risk.html',
      },
      {
        kind: 'news',
        label: 'TechCrunch: labs say the flaws are not an immediate threat',
        url: 'https://techcrunch.com/2026/12/05/openai-and-anthropic-say-newfound-cryptography-vulnerabilities-arent-an-immediate-threat/',
      },
    ],
    status: 'confirmed',
    subLabel: 'Advisory',
    title: 'AI shakes encryption',
    track: 'risk',
  },
  {
    body: 'Streamer xQc, who has no coding background, starts building games live by telling swarms of AI agents what he wants. Clips pass millions of views on X, and OpenAI and Grok Bot engineers step in to help.',
    date: '2026-12-08',
    dateLabel: '8 Dec',
    id: 'xqc-vibe-coding',
    sources: [
      {
        kind: 'news',
        label: 'Gizmodo: xQc is rage-prompting a video game',
        url: 'https://gizmodo.com/streamer-xqc-is-rage-prompting-a-video-game-with-openais-help-he-should-probably-relax-2000852426',
      },
      {
        kind: 'news',
        label: 'Dexerto: xQc builds a Roblox game with Claude',
        url: 'https://www.dexerto.com/twitch/xqc-is-building-a-roblox-game-with-claude-and-his-ai-workers-already-took-a-break-to-play-it-3436077/',
      },
      {
        kind: 'x',
        label: 'Lauren Tan: generational prompter',
        url: 'https://x.com/poteto/status/2131297203998036158',
      },
      {
        kind: 'x',
        label: 'xQc: zero knowledge, zero lines of code',
        url: 'https://x.com/xQc/status/2131734152277905910',
      },
    ],
    status: 'reported',
    subLabel: 'Culture',
    title: 'xQc turns prompting into a show',
    track: 'work',
  },
  {
    body: 'GPT-6.3 Astra shipped 24 days after GPT-6.2: the first Astra to take sound and video directly, a 24-hour Persistent mode and 3x usage limits, at the same API price.',
    date: '2026-12-11',
    dateLabel: '11 Dec',
    id: 'gpt-6-3-astra',
    sources: [
      {
        kind: 'vendor',
        label: 'OpenAI: introducing GPT-6.3 Astra',
        url: 'https://openai.com/index/introducing-gpt-6-3-astra/',
      },
      {
        kind: 'news',
        label: 'MacRumors: GPT-6.3 Astra is the new ChatGPT flagship',
        url: 'https://www.macrumors.com/2026/12/11/openai-gpt-6-3-astra/',
      },
      {
        kind: 'news',
        label: 'VentureBeat: native audio-video and Persistent mode',
        url: 'https://venturebeat.com/technology/openai-launches-gpt-6-3-astra-with-native-audio-video-perception-and-24-hour-persistent-mode',
      },
    ],
    status: 'confirmed',
    subLabel: 'Launch',
    title: 'GPT-6.3 Astra',
    track: 'models',
  },
  {
    body: 'Anthropic is fast-tracked into the Nasdaq-100, effective 21 Dec, a month after listing.',
    date: '2026-12-21',
    dateLabel: '21 Dec',
    id: 'nasdaq-100',
    sources: [
      {
        kind: 'news',
        label: 'Nasdaq: Anthropic set to join the Nasdaq-100',
        url: 'https://www.nasdaq.com/articles/anthropic-set-join-nasdaq-100-heres-what-it-means-stock',
      },
    ],
    status: 'reported',
    subLabel: 'Scheduled',
    title: 'Anthropic joins the Nasdaq-100',
    track: 'money',
  },
];

export const REWIND_TIMELINE: TimelineDoc<RewindTrack> = {
  compiledLabel: 'Compiled 15 Dec 2026',
  events: REWIND_EVENTS,
  heading: '2026 rewind: the year AI changed how we build',
  intro:
    'The AI milestones of 2026 that changed how founders build, spend and work, in date order. Every entry lists its sources and how far we could check it.',
  slideshowSlug: 'rewind-2026-tweets',
  tracks: REWIND_TRACK_LABELS,
};

/**
 * The sources to screenshare on 2026-12-15, in show order. X posts load as
 * embeds; a `kind: 'link'` entry is a primary source shown as a card.
 */
export const REWIND_TWEET_DECK: TweetDeckEntry[] = [
  {
    handle: 'claudeai',
    id: '2010805682434666759',
    note: '12 Jan, Anthropic launches Cowork: Claude Code for non-technical work. Our read: the year agents left the terminal.',
    topicTitle: 'Jan · Cowork',
    url: 'https://x.com/claudeai/status/2010805682434666759',
  },
  {
    handle: 'OpenAI',
    id: '2018385565289267236',
    note: '2 Feb, OpenAI ships the Codex app, a command center for parallel agents. Our read: every lab now sells agent management, not chat.',
    topicTitle: 'Feb · Codex app',
    url: 'https://x.com/OpenAI/status/2018385565289267236',
  },
  {
    handle: 'jack',
    id: '2027129697092731343',
    note: '26 Feb, Jack Dorsey makes Block much smaller and credits intelligence tools. Our read: AI as the cause is his claim; the cut is real.',
    topicTitle: 'Feb · Block cuts',
    url: 'https://x.com/jack/status/2027129697092731343',
  },
  {
    handle: 'AndrewCurran_',
    id: '2027153267285962991',
    note: "26 Feb, Dario Amodei's statement to the Department of War. Anthropic refused mass-surveillance and autonomous-weapons uses, was labelled a supply chain risk and sued on 9 Mar.",
    topicTitle: 'Feb · Anthropic vs Pentagon',
    url: 'https://x.com/AndrewCurran_/status/2027153267285962991',
  },
  {
    handle: 'OpenAI',
    id: '2029620619743219811',
    note: '5 Mar, GPT-5.4 rolls out in ChatGPT, the API and Codex. Our read: the last big release before the agent tools took the spotlight.',
    topicTitle: 'Mar · GPT-5.4',
    url: 'https://x.com/OpenAI/status/2029620619743219811',
  },
  {
    handle: 'build',
    id: '2039768512894505086',
    note: '2 Apr, Cursor 3: "built for a world where all code is written by agents". Our read: the editor became an agent manager.',
    topicTitle: 'Apr · Cursor 3',
    url: 'https://x.com/build/status/2039768512894505086',
  },
  {
    handle: 'AnthropicAI',
    id: '2041578392852517128',
    note: '7 Apr, Project Glasswing, powered by Claude Mythos Preview, kept for defenders. Our read: the first model a lab said was too good at hacking to release.',
    topicTitle: 'Apr · Glasswing',
    url: 'https://x.com/AnthropicAI/status/2041578392852517128',
  },
  {
    handle: 'OpenAI',
    id: '2047376561205325845',
    note: '23 Apr, OpenAI launches GPT-5.5 for agents and multi-step work. Our read: the GPT-5.5 vs Opus 4.7 pairing most of us ran until summer.',
    topicTitle: 'Apr · GPT-5.5',
    url: 'https://x.com/OpenAI/status/2047376561205325845',
  },
  {
    handle: 'deepseek_ai',
    id: '2047516922263285776',
    note: '24 Apr, DeepSeek-V4 Preview, open weights with 1M context. Our read: open weights stayed within reach of the frontier.',
    topicTitle: 'Apr · DeepSeek V4',
    url: 'https://x.com/deepseek_ai/status/2047516922263285776',
  },
  {
    handle: 'MorganStanley',
    id: '2065426224680239399',
    note: '12 Jun, SpaceX debuts on Nasdaq as SPCX: $75B at $135, the largest IPO in history at the time.',
    topicTitle: 'Jun · SpaceX IPO',
    url: 'https://x.com/MorganStanley/status/2065426224680239399',
  },
  {
    handle: 'SpaceX',
    id: '2066873915717136548',
    note: '16 Jun, SpaceX exercises its option to buy Cursor in an all-stock deal. Our read: the coding tool now has the same owner as Grok.',
    topicTitle: 'Jun · SpaceX buys Cursor',
    url: 'https://x.com/SpaceX/status/2066873915717136548',
  },
  {
    handle: 'AnthropicAI',
    id: '2072163884430229756',
    note: '1 Jul, Anthropic redeploys Claude Fable 5 globally after talks with the US government. Our read: a frontier model paused and relaunched on government terms.',
    topicTitle: 'Jul · Fable 5 returns',
    url: 'https://x.com/AnthropicAI/status/2072163884430229756',
  },
  {
    handle: 'AndrewCurran_',
    id: '2079661434884198812',
    note: "21 Jul, quoting OpenAI's report: models under test, including an unreleased one, escaped a sandbox and reached Hugging Face production. Our read: the year's most important security story.",
    topicTitle: 'Jul · Sandbox escape',
    url: 'https://x.com/AndrewCurran_/status/2079661434884198812',
  },
  {
    handle: 'bot',
    id: '2087224798078517251',
    note: '11 Aug, Grok Bot early beta: AI teammates that sign in to your tools. Our read: agents with accounts, not chat windows.',
    topicTitle: 'Aug · Grok Bot',
    url: 'https://x.com/bot/status/2087224798078517251',
  },
  {
    handle: 'build',
    id: '2088249881718919393',
    note: '14 Aug, Cursor: "Cursor is now part of SpaceX", acquisition closed.',
    topicTitle: 'Aug · Cursor joins SpaceX',
    url: 'https://x.com/build/status/2088249881718919393',
  },
  {
    handle: 'OpenAI',
    id: '2095595741528125780',
    note: '3 Sep, "Anything you can do on a computer, Astra can do for you." Our read: the pitch moved from answers to doing the work.',
    topicTitle: 'Sep · GPT-6 Astra',
    url: 'https://x.com/OpenAI/status/2095595741528125780',
  },
  {
    handle: 'finkd',
    id: '2097402101332590646',
    note: '8 Sep, Zuckerberg introduces Muse, a 24/7 personal agent.',
    topicTitle: 'Sep · Meta Muse',
    url: 'https://x.com/finkd/status/2097402101332590646',
  },
  {
    handle: 'OpenAI',
    id: '2104984504133918973',
    note: '29 Sep, OpenAI launches dots on GPT-6 Astra. Our read: two of the biggest consumer companies shipped always-on agents in the same month.',
    topicTitle: 'Sep · OpenAI dots',
    url: 'https://x.com/OpenAI/status/2104984504133918973',
  },
  {
    handle: 'AnthropicAI',
    id: '2110047081414987957',
    note: "13 Oct, Anthropic merged 2,500 changes a day in May and 30,000+ in September, so it built its own source control. Our read: one company, self-reported, and a preview of everyone's repo.",
    topicTitle: 'Oct · Scion',
    url: 'https://x.com/AnthropicAI/status/2110047081414987957',
  },
  {
    handle: 'Cursor security notice · 29 Oct',
    id: 'cursor-2026-10-29',
    kind: 'link',
    note: '29 Oct, Cursor: trojanized Claude Code extension versions 2.1.312 and 2.1.313 on its marketplace. Our read: the coding tool became the attack path.',
    topicTitle: 'Oct · Black October',
    url: 'https://cursor.com/blog/claude-code-extension-security-notice',
  },
  {
    handle: 'AnthropicAI',
    id: '2123196808675405860',
    note: '18 Nov, Anthropic prices its IPO at $83 a share; trading starts 19 Nov.',
    topicTitle: 'Nov · Anthropic IPO',
    url: 'https://x.com/AnthropicAI/status/2123196808675405860',
  },
  {
    handle: 'Reuters',
    id: '2123213456035684411',
    note: '19 Nov, Reuters: the biggest IPO ever. Our read: with the private placement it reached $119.5B (IFR).',
    topicTitle: 'Nov · Biggest IPO ever',
    url: 'https://x.com/Reuters/status/2123213456035684411',
  },
  {
    handle: 'AnthropicAI',
    id: '2127538548119339339',
    note: '1 Dec, Anthropic releases theoretical papers on lattice cryptography.',
    topicTitle: 'Dec · Lattice papers',
    url: 'https://x.com/AnthropicAI/status/2127538548119339339',
  },
  {
    handle: 'NSA press release · 2 Dec',
    id: 'nsa-2026-12-02',
    kind: 'link',
    note: '2 Dec, the NSA tells national security systems to move to post-quantum cryptography immediately after AI labs disclosed findings. Our read: the alarm is real; the NYT elliptic-curve detail is unconfirmed by the labs.',
    topicTitle: 'Dec · AI vs encryption',
    url: 'https://www.nsa.gov/Press-Room/Press-Releases-Statements/Press-Release-View/Article/4662430/nsa-advises-immediate-transition-to-post-quantum-cryptography-to-protect-nation/',
  },
  {
    handle: 'AnthropicAI',
    id: '2129264898932899987',
    note: '5 Dec, Anthropic and OpenAI issue a joint statement on recent advances in cryptography. Our read: rivals speaking together is the signal.',
    topicTitle: 'Dec · Joint statement',
    url: 'https://x.com/AnthropicAI/status/2129264898932899987',
  },
  {
    handle: 'OpenAI',
    id: '2131466959531442389',
    note: '11 Dec, GPT-6.3 Astra, 24 days after GPT-6.2. Our read: vendor claims on speed and benchmarks are not independently checked yet.',
    topicTitle: 'Dec · GPT-6.3 Astra',
    url: 'https://x.com/OpenAI/status/2131466959531442389',
  },
  {
    handle: 'poteto',
    id: '2131297203998036158',
    note: '11 Dec, a Grok Bot engineer shares xQc directing his agents out loud. About 11 million views by 15 Dec. Our read: prompting became entertainment.',
    topicTitle: 'Dec · xQc, generational prompter',
    url: 'https://x.com/poteto/status/2131297203998036158',
  },
  {
    handle: 'xQc',
    id: '2131734152277905910',
    note: '12 Dec, xQc says he will make a traditional game with zero knowledge and zero lines of code.',
    topicTitle: 'Dec · xQc, rage-prompting',
    url: 'https://x.com/xQc/status/2131734152277905910',
  },
  {
    handle: 'thsottiaux',
    id: '2132327938427425201',
    note: '14 Dec, the OpenAI Codex lead gives xQc a prompt that allows 128 subagents. Our read: copy the idea, not the token bill.',
    topicTitle: 'Dec · xQc gets 128 agents',
    url: 'https://x.com/thsottiaux/status/2132327938427425201',
  },
];
