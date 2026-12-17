import type { TrendItem } from '@shipshitshow/types';

export type SeriesTemplateId =
  | 'tool-job'
  | 'tool-vs-tool'
  | 'cut-bill'
  | 'follow-up';

export interface SeriesTemplate {
  description: string;
  example: string;
  id: SeriesTemplateId;
  label: string;
  titlePattern: string;
}

export const SERIES_TEMPLATES: readonly SeriesTemplate[] = [
  {
    description:
      'Hand one concrete business job (leads, inbox, support, billing) to a named AI tool and show the real outcome.',
    example: 'I Gave ChatGPT My Sales Inbox',
    id: 'tool-job',
    label: 'Tool Does a Job',
    titlePattern: 'I Gave [Tool] My [Job]',
  },
  {
    description:
      'Put two named tools head-to-head on the exact same real business task and pick a winner.',
    example: 'Fable 5.2 vs Gemini 4 Neon at Real Work',
    id: 'tool-vs-tool',
    label: 'Tool vs Tool',
    titlePattern: '[Tool A] vs [Tool B] at Real Work',
  },
  {
    description:
      'Audit a real AI bill or workflow, show what we turned off, and report the dollar or time delta.',
    example: 'We Cut Our Grok Bot Bill',
    id: 'cut-bill',
    label: 'Cut the Bill',
    titlePattern: 'We Cut Our [Tool] Bill',
  },
  {
    description:
      'Revisit a previous tool test 2–4 weeks later to report whether it actually made money or stayed turned on.',
    example: 'Grok Bot Found Leads. Did They Buy?',
    id: 'follow-up',
    label: 'Follow-Up Proof',
    titlePattern: '[Tool] Follow-Up: Did It Pay Off?',
  },
];

export const BENCHMARK_2027_NAMED_TOOL_MEDIAN = 225;
export const SHORTS_JAN_TEST_MAX_SECONDS = 35;
export const TITLE_TARGET_CHARS = 40;
export const TITLE_HARD_LIMIT_CHARS = 45;

const NAMED_TOOL_PATTERNS: ReadonlyArray<{ label: string; pattern: RegExp }> = [
  { label: 'Grok Bot', pattern: /\bgrok\s*bot\b/i },
  { label: 'Grok', pattern: /\bgrok(?:\s*\d+(?:\.\d+)?)?\b/i },
  { label: 'Claude Code', pattern: /\bclaude\s*code\b/i },
  { label: 'Claude Duet', pattern: /\bclaude\s*duet\b/i },
  {
    label: 'Claude',
    pattern: /\bclaude(?:\s*(?:opus|sonnet|haiku|fable|mythos))?\b/i,
  },
  { label: 'Fable', pattern: /\bfable(?:\s*\d+(?:\.\d+)?)?\b/i },
  { label: 'Opus', pattern: /\bopus(?:\s*\d+(?:\.\d+)?)?\b/i },
  { label: 'Sonnet', pattern: /\bsonnet(?:\s*\d+(?:\.\d+)?)?\b/i },
  { label: 'ChatGPT', pattern: /\bchatgpt\b/i },
  { label: 'OpenAI Dots', pattern: /\b(?:openai\s+)?dots\b/i },
  { label: 'OpenAI', pattern: /\bopenai\b/i },
  {
    label: 'GPT',
    pattern: /\bgpt[-\s]?\d+(?:\.\d+)?\b|\bgpt\s+(?:astra|sol)\b/i,
  },
  { label: 'Astra', pattern: /\bastra(?:\s*\d+(?:\.\d+)?)?\b/i },
  { label: 'Codex', pattern: /\bcodex\b/i },
  { label: 'Gemini', pattern: /\bgemini(?:\s*\d+(?:\.\d+)?)?(?:\s*neon)?\b/i },
  { label: 'Cursor', pattern: /\bcursor\b/i },
  { label: 'Anthropic', pattern: /\banthropic\b/i },
  { label: 'Perplexity', pattern: /\bperplexity\b/i },
  { label: 'Genfeed', pattern: /\bgenfeed(?:\.ai)?\b/i },
  { label: 'HeyGen', pattern: /\bheygen\b/i },
  { label: 'ElevenLabs', pattern: /\belevenlabs\b/i },
  { label: 'OpenClaw', pattern: /\bopenclaw\b/i },
  { label: 'Paperclip', pattern: /\bpaperclip\b/i },
  { label: 'pstack', pattern: /\bpstack\b/i },
  { label: 'Sora', pattern: /\bsora\b/i },
  { label: 'Intercom Fin', pattern: /\bintercom\s*fin\b|\bfin\.ai\b/i },
  { label: 'Cloudflare', pattern: /\bcloudflare\b/i },
  { label: 'Stripe', pattern: /\bstripe\b/i },
  { label: 'MCP', pattern: /\bmcp\b/i },
  { label: 'Supabase', pattern: /\bsupabase\b/i },
  { label: 'Vercel', pattern: /\bvercel\b/i },
  { label: 'Notion', pattern: /\bnotion\b/i },
  { label: 'Linear', pattern: /\blinear\b/i },
  { label: 'n8n', pattern: /\bn8n\b/i },
  { label: 'Zapier', pattern: /\bzapier\b/i },
  { label: 'Moltbook', pattern: /\bmoltbook\b/i },
  { label: 'HeyPocket', pattern: /\bheypocket\b/i },
  { label: 'Meta Muse', pattern: /\bmuse\b/i },
];

const BUSINESS_JOB_PATTERN =
  /\b(lead|leads|customer|customers|sales|inbox|email|support|ticket|tickets|bill|billing|invoice|cost|price|pricing|revenue|money|profit|saas|client|clients|marketing|outreach|crm|workflow|ops|hiring|edit|editing|video|content|security|hack|hacked)\b/i;

const COMPARISON_PATTERN = /\bvs\.?\b|\bversus\b|\bcompared\b|\bbetter than\b/i;
const COST_PATTERN =
  /\bbill\b|\bcost\b|\bpricing\b|\bprice\b|\bcheaper\b|\bcut\b|\bsave\b|\$\d+/i;

/**
 * Extracts distinct named AI tools, models, or platforms from text.
 * Matches the 2027 plan rule: named tools averaged 225 median views vs 47 generic.
 * Suppresses generic parent names (e.g. "Claude", "Grok") when a more specific
 * product in the same family (e.g. "Claude Code", "Grok Bot") already matched.
 */
export function detectNamedTools(text: string): string[] {
  if (!text) return [];
  const found: string[] = [];
  for (const { label, pattern } of NAMED_TOOL_PATTERNS) {
    if (!pattern.test(text)) continue;
    const lower = label.toLowerCase();
    const subsumed = found.some((existing) =>
      existing.toLowerCase().includes(lower),
    );
    if (!subsumed) {
      found.push(label);
    }
  }
  return found;
}

export type Trend2027Tier = 'test_ready' | 'named_tool' | 'generic';

export interface Trend2027Score {
  hasBusinessJob: boolean;
  namedTools: string[];
  reason: string;
  suggestedTemplateId: SeriesTemplateId;
  tier: Trend2027Tier;
}

/**
 * Scores a Trend Radar item against the 2027 growth rubric:
 * - `test_ready`: names a tool AND ties to a concrete business job (highest priority)
 * - `named_tool`: names a tool (needs a business job angle before going live)
 * - `generic`: no named tool (historically 47 median views; skip unless reframed)
 */
export function scoreTrendFor2027(
  item: Pick<TrendItem, 'title' | 'summary'>,
): Trend2027Score {
  const combined = [item.title, item.summary ?? ''].join(' ');
  const namedTools = detectNamedTools(combined);
  const hasBusinessJob = BUSINESS_JOB_PATTERN.test(combined);

  let suggestedTemplateId: SeriesTemplateId = 'tool-job';
  if (COMPARISON_PATTERN.test(combined) || namedTools.length >= 2) {
    suggestedTemplateId = 'tool-vs-tool';
  } else if (COST_PATTERN.test(combined)) {
    suggestedTemplateId = 'cut-bill';
  }

  if (namedTools.length > 0 && hasBusinessJob) {
    return {
      hasBusinessJob,
      namedTools,
      reason: `${namedTools.slice(0, 2).join(' + ')} tied to a business job`,
      suggestedTemplateId,
      tier: 'test_ready',
    };
  }
  if (namedTools.length > 0) {
    return {
      hasBusinessJob,
      namedTools,
      reason: `Names ${namedTools[0]} — add a concrete business job`,
      suggestedTemplateId,
      tier: 'named_tool',
    };
  }
  return {
    hasBusinessJob,
    namedTools: [],
    reason: 'No named tool yet (generic topics averaged 47 views)',
    suggestedTemplateId: 'tool-job',
    tier: 'generic',
  };
}

function clampTitle(title: string): string {
  const clean = title.replace(/\s+/g, ' ').trim();
  if (clean.length <= TITLE_HARD_LIMIT_CHARS) return clean;
  return `${clean.slice(0, TITLE_HARD_LIMIT_CHARS - 1).trimEnd()}…`;
}

/**
 * Turns a Trend Radar item + chosen 2027 series template into a pre-structured
 * backlog topic payload ready for `POST /api/topics`.
 */
export function build2027SeriesTopicDraft(
  templateId: SeriesTemplateId,
  item: Pick<TrendItem, 'title' | 'url' | 'source' | 'summary'>,
): {
  body: string;
  source: string;
  title: string;
} {
  const score = scoreTrendFor2027(item);
  const primaryTool = score.namedTools[0] ?? 'This Tool';
  const secondaryTool = score.namedTools[1] ?? 'Claude';

  let title: string;
  switch (templateId) {
    case 'tool-vs-tool':
      title = clampTitle(`${primaryTool} vs ${secondaryTool}: Real Work`);
      break;
    case 'cut-bill':
      title = clampTitle(`We Cut Our ${primaryTool} Bill`);
      break;
    case 'follow-up':
      title = clampTitle(`${primaryTool}: Did It Actually Pay Off?`);
      break;
    default:
      title = clampTitle(`${primaryTool}: Real Business Test`);
      break;
  }

  const template = SERIES_TEMPLATES.find((t) => t.id === templateId);
  const lines = [
    `## 2027 Series Format`,
    `- **Template:** ${template?.label ?? templateId} (${template?.titlePattern ?? ''})`,
    `- **Named tool(s):** ${score.namedTools.length > 0 ? score.namedTools.join(', ') : 'TBD — name a real tool before locking'}`,
    `- **Source:** [${item.title}](${item.url})`,
    '',
    '## Before Recording (30-Min Test)',
    '- [ ] Run one real business job with this tool',
    '- [ ] Capture proof (screenshot, invoice, bill, or failure)',
    '- [ ] Lock Vincent & Mitchell 1-line verdicts (find the split)',
    '- [ ] Shoot the 20–30s Cold Open LAST (2–3 takes once the best result is known)',
    '',
    '## End-Screen Bridge & Next-Week Tease (10s close)',
    '- **Watch next (end screen + pinned comment):** Link to our closest related tool test',
    '- **Next week tease:** Name the exact tool + business job we are testing next week',
    '',
    '## Planned Shorts (20–35s cap, tool name in first 2s)',
    `1. **Short 1:** "${primaryTool} just replaced [job] — here is the real result."`,
    `2. **Short 2:** "The catch nobody tells you about ${primaryTool}."`,
    `3. **Short 3:** "Would we keep paying for ${primaryTool} next month?"`,
  ];

  if (item.summary) {
    lines.push('', '## Source Notes', item.summary.trim());
  }

  return {
    body: lines.join('\n'),
    source: item.url,
    title,
  };
}

export interface PlannedShortHook {
  hook: string;
  targetSeconds: number;
  toolName: string;
}

export interface PreflightReadinessInput {
  coldOpenHook: string;
  episodeTitle: string;
  nextEpisodeTease?: string;
  proofAsset?: string;
  shortHooks?: PlannedShortHook[];
  titlePromise: string;
  verdicts: Array<{ mitchell: string; segment: string; vincent: string }>;
}

export interface ReadinessCheck {
  detail: string;
  id: string;
  label: string;
  passed: boolean;
}

export interface PreflightReadiness {
  checks: ReadinessCheck[];
  passedCount: number;
  ready: boolean;
  totalCount: number;
}

function isFilledVerdict(value: string): boolean {
  const trimmed = value.trim().toLowerCase();
  return trimmed.length > 0 && trimmed !== 'open' && trimmed !== 'tbd';
}

function wordCount(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

/**
 * Evaluates whether the next episode meets the 2027 pre-production gates
 * before going live.
 */
export function evaluatePreflightReadiness(
  input: PreflightReadinessInput,
): PreflightReadiness {
  const titleTools = detectNamedTools(
    `${input.episodeTitle} ${input.titlePromise}`,
  );
  const titleLen = input.episodeTitle.trim().length;
  const coldOpenWords = wordCount(input.coldOpenHook);
  const proofFilled = (input.proofAsset ?? '').trim().length > 0;
  const teaseFilled = (input.nextEpisodeTease ?? '').trim().length > 0;

  const filledVerdicts = input.verdicts.filter(
    (v) => isFilledVerdict(v.vincent) && isFilledVerdict(v.mitchell),
  ).length;
  const verdictsLocked =
    input.verdicts.length > 0 && filledVerdicts === input.verdicts.length;

  const validShortHooks = (input.shortHooks ?? []).filter(
    (s) =>
      s.hook.trim().length > 0 &&
      s.targetSeconds > 0 &&
      s.targetSeconds <= SHORTS_JAN_TEST_MAX_SECONDS,
  ).length;

  const checks: ReadinessCheck[] = [
    {
      detail:
        titleTools.length > 0
          ? `Detected: ${titleTools.slice(0, 3).join(', ')}`
          : 'Add a named AI tool to the title or promise (5× median views)',
      id: 'named_tool',
      label: 'Named tool in title/promise',
      passed: titleTools.length > 0,
    },
    {
      detail:
        titleLen === 0
          ? 'No title yet'
          : `${titleLen} chars (target ≤${TITLE_TARGET_CHARS}, hard max ${TITLE_HARD_LIMIT_CHARS})`,
      id: 'title_length',
      label: `One-line title (≤${TITLE_HARD_LIMIT_CHARS} chars)`,
      passed: titleLen > 0 && titleLen <= TITLE_HARD_LIMIT_CHARS,
    },
    {
      detail: proofFilled
        ? 'Proof asset linked'
        : 'Attach 1 real test result (screen, bill, leads, or failure)',
      id: 'proof_asset',
      label: 'Firsthand proof ready',
      passed: proofFilled,
    },
    {
      detail:
        coldOpenWords === 0
          ? 'Write the exact first sentence after countdown'
          : `${coldOpenWords} words (max 20)`,
      id: 'cold_open',
      label: 'Cold open locked (≤20 words)',
      passed: coldOpenWords > 0 && coldOpenWords <= 20,
    },
    {
      detail:
        input.verdicts.length === 0
          ? 'Add at least 1 segment verdict'
          : `${filledVerdicts}/${input.verdicts.length} segments locked by both hosts`,
      id: 'host_verdicts',
      label: 'Vincent & Mitchell verdicts locked',
      passed: verdictsLocked,
    },
    {
      detail: `${validShortHooks}/3 hooks ready at ≤${SHORTS_JAN_TEST_MAX_SECONDS}s`,
      id: 'short_hooks',
      label: `3 Short hooks (≤${SHORTS_JAN_TEST_MAX_SECONDS}s)`,
      passed: validShortHooks >= 3,
    },
    {
      detail: teaseFilled
        ? 'End-screen bridge & next-week tease locked'
        : 'Add 10s bridge to a related video + next week’s tool test',
      id: 'next_episode_tease',
      label: 'End-screen bridge & next tease',
      passed: teaseFilled,
    },
  ];

  const passedCount = checks.filter((c) => c.passed).length;
  return {
    checks,
    passedCount,
    ready: passedCount === checks.length,
    totalCount: checks.length,
  };
}
