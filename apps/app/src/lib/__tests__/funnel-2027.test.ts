import { describe, expect, it } from 'bun:test';
import {
  build2027SeriesTopicDraft,
  detectNamedTools,
  evaluatePreflightReadiness,
  scoreTrendFor2027,
} from '../funnel-2027';

describe('funnel-2027', () => {
  it('detects named AI tools without false positives on generic topics', () => {
    expect(detectNamedTools('Grok Bot Finds Customers While I Sleep')).toEqual([
      'Grok Bot',
    ]);
    expect(detectNamedTools('ChatGPT vs Claude: 2027 Predictions')).toEqual([
      'Claude',
      'ChatGPT',
    ]);
    expect(detectNamedTools('2026: The Year AI Changed Everything')).toEqual(
      [],
    );
  });

  it('scores Trend Radar items into test_ready, named_tool, and generic tiers', () => {
    const testReady = scoreTrendFor2027({
      summary: 'Automated support tickets with Claude Code',
      title: 'How we cut our Claude support bill by 60%',
    });
    expect(testReady.tier).toBe('test_ready');
    expect(testReady.suggestedTemplateId).toBe('cut-bill');

    const namedOnly = scoreTrendFor2027({
      summary: 'New release notes',
      title: 'OpenAI releases ChatGPT update',
    });
    expect(namedOnly.tier).toBe('named_tool');

    const generic = scoreTrendFor2027({
      summary: 'Macro thoughts',
      title: 'Why the future of intelligence is changing',
    });
    expect(generic.tier).toBe('generic');
  });

  it('builds a <=45-char 2027 series topic draft with Short hook slots', () => {
    const draft = build2027SeriesTopicDraft('tool-vs-tool', {
      source: 'hackernews',
      summary: 'Comparing inbox automation',
      title: 'ChatGPT Dots vs Claude Duet for small business teams',
      url: 'https://example.com/compare',
    });
    expect(draft.title.length).toBeLessThanOrEqual(45);
    expect(draft.title).toContain('Claude');
    expect(draft.body).toContain('End-Screen Bridge & Next-Week Tease');
    expect(draft.body).toContain('Planned Shorts (20–35s cap');
    expect(draft.source).toBe('https://example.com/compare');
  });

  it('evaluates pre-flight readiness across all 7 gates', () => {
    const incomplete = evaluatePreflightReadiness({
      coldOpenHook: '',
      episodeTitle: '2026: The Year AI Changed Everything',
      nextEpisodeTease: '',
      proofAsset: '',
      shortHooks: [],
      titlePromise: '',
      verdicts: [{ mitchell: 'Open', segment: 'Seg 1', vincent: 'Open' }],
    });
    expect(incomplete.ready).toBe(false);
    expect(incomplete.passedCount).toBe(1); // only title length <= 45

    const complete = evaluatePreflightReadiness({
      coldOpenHook:
        'ChatGPT and Claude both want your inbox. Here is which one earned it.',
      episodeTitle: 'ChatGPT vs Claude: 2027 Picks',
      nextEpisodeTease:
        'Watch Grok Bot Finds Customers next; next week we audit our Grok Bot bill.',
      proofAsset: 'https://show.shipshit.dev/proof/bill.png',
      shortHooks: [
        {
          hook: 'I gave ChatGPT my sales inbox.',
          targetSeconds: 28,
          toolName: 'ChatGPT',
        },
        {
          hook: 'Cancel this AI tool first.',
          targetSeconds: 30,
          toolName: 'Grok Bot',
        },
        {
          hook: 'Nobody will pay for your MCP.',
          targetSeconds: 32,
          toolName: 'MCP',
        },
      ],
      titlePromise:
        'Pick ChatGPT or Claude for a small business inbox in 2027.',
      verdicts: [
        {
          mitchell: 'Grok Bot stays.',
          segment: 'Seg 1',
          vincent: 'Claude wins.',
        },
      ],
    });
    expect(complete.ready).toBe(true);
    expect(complete.passedCount).toBe(7);
  });
});
