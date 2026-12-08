import type { TrendItem } from '@shipshitshow/types';

const AI_PATTERNS = [
  /\bai\b/i,
  /artificial intelligence/i,
  /\bllm\b/i,
  /machine learning/i,
  /\bml\b/i,
  /\bgpt/i,
  /chatgpt/i,
  /claude/i,
  /anthropic/i,
  /openai/i,
  /gemini/i,
  /\bgrok\b/i,
  /\bopus\b/i,
  /\bsonnet\b/i,
  /\bfable\b/i,
  /copilot/i,
  /cursor/i,
  /codex/i,
  /openclaw/i,
  /windsurf/i,
  /replit/i,
  /\bmcp\b/i,
  /llama/i,
  /mistral/i,
  /qwen/i,
  /deepseek/i,
  /perplexity/i,
  /elevenlabs/i,
  /stable diffusion/i,
  /diffusion/i,
  /agentic/i,
  /\bai agents?\b/i,
  /coding agents?/i,
  /voice (agent|bot)/i,
  /prompt/i,
  /inference/i,
  /fine[- ]tune/i,
  /\brag\b/i,
  /vector embedding/i,
  /vibe cod/i,
  /\bn8n\b/i,
  /\bzapier\b/i,
  /open[- ]source alternative/i,
  /replac\w* (a|an|our|their|the|my) (saas|crm|help ?desk|vendor)/i,
  /\bsaas\b/i,
  /\bautomat(e|ed|ing|ion)\b/i,
];

export function isAIRelevant(item: TrendItem): boolean {
  // Curated peer watchlist and GitHub AI queries are already domain-scoped.
  if (item.source === 'watchlist' || item.source === 'github') return true;
  if ((item.showScore ?? 0) >= 30) return true;
  const haystack = [item.title, item.summary, item.url, item.subreddit]
    .filter(Boolean)
    .join(' ');
  return AI_PATTERNS.some((pattern) => pattern.test(haystack));
}
