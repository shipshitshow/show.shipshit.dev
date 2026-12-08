import { describe, expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { StreamArtifactsPanel } from '@/components/artifacts/StreamArtifactsPanel';
import { CoHostAgentHeaderActions } from '@/components/livestreams/CoHostAgentActions';
import { PublicTalkingPointsTabs } from '@/components/livestreams/PublicTalkingPointsTabs';
import { StreamPromptsPanel } from '@/components/livestreams/StreamPromptsPanel';
import { ARTIFACTS } from '@/lib/artifacts/registry';
import type { CoHostAgentBrief } from '@/lib/talking-points-llms';

describe('public livestream notes', () => {
  test('offer an Artifacts tab next to the existing tabs', () => {
    const markup = renderToStaticMarkup(
      <PublicTalkingPointsTabs
        artifacts={<p>artifact list</p>}
        prompts={<p>prompt list</p>}
        ressources={<p>resource list</p>}
        talkingPoints={<p>rundown</p>}
      />,
    );
    for (const label of ['Talking Points', 'Ressources', 'Prompts']) {
      expect(markup).toContain(label);
    }
    expect(markup).toContain('Artifacts');
    expect(markup).toContain('rundown');
  });

  test('the Artifacts panel lists what is attached to the stream', () => {
    const markup = renderToStaticMarkup(
      <StreamArtifactsPanel date="2026-11-03" slug="upcoming" />,
    );
    for (const artifact of ARTIFACTS.filter((item) =>
      item.streams.includes('2026-11-03'),
    )) {
      expect(markup).toContain(`href="/artifacts/${artifact.slug}"`);
      expect(markup).toContain(artifact.title);
    }
    expect(markup).toContain('href="/talking-points/upcoming/artifacts"');
    expect(markup).toContain('href="/artifacts"');
  });

  test('the Artifacts panel says so when nothing is attached', () => {
    const markup = renderToStaticMarkup(
      <StreamArtifactsPanel date="2020-01-07" slug="2020-01-07" />,
    );
    expect(markup).toContain('No artifacts are attached');
    expect(markup).not.toContain('href="/artifacts/');
  });

  test('renders header agent actions and the Co-Host Agent Prompt card in Prompts', () => {
    const brief: CoHostAgentBrief = {
      date: '2026-12-08',
      llmsPath: '/talking-points/2026-12-08/llms.txt',
      llmsText: '# Brief',
      llmsUrl: 'https://show.shipshit.dev/talking-points/2026-12-08/llms.txt',
      pageUrl: 'https://show.shipshit.dev/talking-points/2026-12-08',
      prompt: 'Read the full talking points here.',
      title: 'Did AI Just Break Encryption?',
    };

    const headerMarkup = renderToStaticMarkup(
      <CoHostAgentHeaderActions
        llmsPath={brief.llmsPath}
        prompt={brief.prompt}
      />,
    );
    expect(headerMarkup).toContain('Copy for Agent');
    expect(headerMarkup).toContain(
      'href="/talking-points/2026-12-08/llms.txt"',
    );

    const promptsMarkup = renderToStaticMarkup(
      <StreamPromptsPanel brief={brief} cards={[]} />,
    );
    expect(promptsMarkup).toContain('Co-Host Agent Prompt');
    expect(promptsMarkup).toContain('Copy prompt');
    expect(promptsMarkup).toContain('Copy full brief (.md)');
    expect(promptsMarkup).toContain(
      'href="/talking-points/2026-12-08/llms.txt?download=1"',
    );
    expect(promptsMarkup).toContain('Read the full talking points here.');
  });
});
