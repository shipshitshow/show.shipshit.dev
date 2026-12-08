import { describe, expect, test } from 'bun:test';
import {
  createGenfeedDraft,
  createGenfeedScheduledRelease,
} from '@/lib/genfeed/client';
import { buildEpisodeReleasePack } from '@/lib/genfeed/release-pack';
import { normalizeSubscriberEmail } from '@/lib/subscribers-store';

describe('buildEpisodeReleasePack', () => {
  test('generates vault-compliant LinkedIn, X, and Instagram Reel drafts with UTMs', () => {
    const pack = buildEpisodeReleasePack({
      date: '2026-12-08',
      episodeTitle: 'Did AI Just Break Encryption?',
      shortTitles: ['AI Breaks Bad Passwords', 'Never Trust Default Auth'],
      topicTitles: ['Quantum vs AI Cracking', 'What Founders Should Rotate'],
      youtubeUrl: 'https://youtu.be/abc123XYZ01',
    });

    expect(pack.campaign).toBe('ep-261208-did-ai-just-break-encryption');
    expect(pack.items.every((item) => item.aiGenerated === false)).toBe(true);

    const linkedinEpisode = pack.items.find(
      (i) => i.id === '2026-12-08-linkedin-episode',
    );
    expect(linkedinEpisode?.text).toContain("We're discussing...");
    expect(linkedinEpisode?.firstComment).toContain('utm_source=linkedin');
    expect(linkedinEpisode?.firstComment).toContain(
      'utm_campaign=ep-261208-did-ai-just-break-encryption',
    );

    const xEpisode = pack.items.find((i) => i.id === '2026-12-08-x-episode');
    expect(xEpisode?.firstComment).toContain('utm_source=x');

    const reel1 = pack.items.find(
      (i) => i.id === '2026-12-08-instagram-reel-1',
    );
    expect(reel1?.title).toBe('AI Breaks Bad Passwords');
    expect(reel1?.text).toContain('#AI #Founders #Startups');
  });
});

describe('Genfeed MCP client safety rules', () => {
  test('createGenfeedDraft never sends confirmed flag and disables aiGenerated', async () => {
    const prevKey = process.env.GENFEED_API_KEY;
    process.env.GENFEED_API_KEY = 'gf_test_token';
    const captured: Array<{ body: Record<string, unknown>; auth: string }> = [];

    const mockFetch = (async (
      _url: string | URL | Request,
      init?: RequestInit,
    ) => {
      captured.push({
        auth: String((init?.headers as Record<string, string>)?.Authorization),
        body: JSON.parse(String(init?.body)) as Record<string, unknown>,
      });
      return new Response(
        JSON.stringify({
          result: { structuredContent: { id: 'post_123' } },
        }),
        { headers: { 'Content-Type': 'application/json' }, status: 200 },
      );
    }) as typeof fetch;

    try {
      const res = await createGenfeedDraft(
        {
          brandId: 'brand_1',
          content: 'Sharp take.',
          platform: 'linkedin',
          title: 'Sharp Take',
        },
        mockFetch,
      );
      expect(res.id).toBe('post_123');
      expect(captured[0].auth).toBe('Bearer gf_test_token');
      const params = captured[0].body.params as {
        arguments: Record<string, unknown>;
        name: string;
      };
      expect(params.name).toBe('create_post');
      expect(params.arguments.confirmed).toBeUndefined();
      expect(params.arguments.aiGenerated).toBe(false);
    } finally {
      if (prevKey === undefined) delete process.env.GENFEED_API_KEY;
      else process.env.GENFEED_API_KEY = prevKey;
    }
  });

  test('createGenfeedScheduledRelease returns pending approval ID without resolving it', async () => {
    const prevKey = process.env.GENFEED_API_KEY;
    process.env.GENFEED_API_KEY = 'gf_test_token';
    const calledTools: string[] = [];

    const mockFetch = (async (
      _url: string | URL | Request,
      init?: RequestInit,
    ) => {
      const parsed = JSON.parse(String(init?.body)) as {
        params: { name: string };
      };
      calledTools.push(parsed.params.name);
      if (parsed.params.name === 'create_scheduled_release') {
        return new Response(
          JSON.stringify({
            result: {
              structuredContent: {
                approvalId: 'apr_999',
                status: 'pending_approval',
              },
            },
          }),
          { headers: { 'Content-Type': 'application/json' }, status: 200 },
        );
      }
      return new Response(
        JSON.stringify({ result: { structuredContent: { errors: [] } } }),
        { headers: { 'Content-Type': 'application/json' }, status: 200 },
      );
    }) as typeof fetch;

    try {
      const res = await createGenfeedScheduledRelease(
        {
          baseContent: 'Post copy',
          brandId: 'brand_1',
          credentialId: 'cred_1',
          idempotencyKey: 'sss:2026-12-08:linkedin:1',
          platform: 'linkedin',
          title: 'Episode Post',
        },
        mockFetch,
      );
      expect(calledTools).toEqual([
        'get_scheduler_capabilities',
        'validate_scheduler_target',
        'create_scheduled_release',
      ]);
      expect(res.pendingApproval).toBe(true);
      expect(res.approvalId).toBe('apr_999');
    } finally {
      if (prevKey === undefined) delete process.env.GENFEED_API_KEY;
      else process.env.GENFEED_API_KEY = prevKey;
    }
  });
});

describe('normalizeSubscriberEmail', () => {
  test('normalizes valid emails and rejects junk', () => {
    expect(normalizeSubscriberEmail(' Founder@Example.COM ')).toBe(
      'founder@example.com',
    );
    expect(normalizeSubscriberEmail('not-an-email')).toBeNull();
  });
});
