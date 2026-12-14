import { BRAND } from '@shipshitshow/ui/brand';
import { ArrowLeft } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTweet } from 'react-tweet/api';
import { TimelineArtifact } from '@/components/artifacts/TimelineArtifact';
import { BrandMark } from '@/components/BrandMark';
import { TweetSlider } from '@/components/livestreams/TweetSlider';
import {
  AGENT_SECURITY_TIMELINE,
  TWEET_DECK,
} from '@/lib/artifacts/agent-security-2026-10';
import { ENCRYPTION_TWEET_DECK } from '@/lib/artifacts/encryption-2026-12';
import { MODEL_SHOWDOWN_TWEET_DECK } from '@/lib/artifacts/model-showdown-2026-11';
import { ARTIFACTS, getArtifact } from '@/lib/artifacts/registry';
import {
  REWIND_TIMELINE,
  REWIND_TWEET_DECK,
} from '@/lib/artifacts/rewind-2026-12';
import type { TimelineDoc } from '@/lib/artifacts/timeline';
import { TIMELINE_DEAD_TWEET_DECK } from '@/lib/artifacts/timeline-dead-2026-11';
import { VIBE_EDITING_TWEET_DECK } from '@/lib/artifacts/vibe-editing-2026-11';
import { logError } from '@/lib/logger';
import { buildDefaultMetadata } from '@/lib/site';
import { loadTweetSlides, type TweetDeckEntry } from '@/lib/tweet-slider';

export const revalidate = 600;

const TWEET_DECKS: Record<string, TweetDeckEntry[]> = {
  'agent-security-tweets': TWEET_DECK,
  'encryption-tweets': ENCRYPTION_TWEET_DECK,
  'model-showdown-tweets': MODEL_SHOWDOWN_TWEET_DECK,
  'rewind-2026-tweets': REWIND_TWEET_DECK,
  'timeline-dead-tweets': TIMELINE_DEAD_TWEET_DECK,
  'vibe-editing-tweets': VIBE_EDITING_TWEET_DECK,
};

const TIMELINES: Record<string, TimelineDoc> = {
  'agent-security-timeline': AGENT_SECURITY_TIMELINE,
  'rewind-2026-timeline': REWIND_TIMELINE,
};

export function generateStaticParams() {
  return ARTIFACTS.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const artifact = getArtifact(slug);
  if (!artifact) return { title: `Not found — ${BRAND.identity.show_name}` };
  return {
    ...buildDefaultMetadata(),
    description: artifact.summary,
    title: `${artifact.title} — ${BRAND.identity.show_name}`,
  };
}

async function fetchTweet(id: string) {
  try {
    return await getTweet(id, { next: { revalidate: 600 } } as RequestInit);
  } catch (error) {
    logError('artifact_tweet_fetch_failed', error, { id });
    throw error;
  }
}

export default async function ArtifactPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const artifact = getArtifact(slug);
  if (!artifact) notFound();

  if (artifact.kind === 'tweets') {
    const deck = TWEET_DECKS[artifact.slug];
    if (!deck) notFound();
    const slides = await loadTweetSlides(deck, fetchTweet);
    return (
      <TweetSlider
        backHref="/artifacts"
        date={artifact.slug}
        slides={slides}
        title={artifact.title}
      />
    );
  }

  const doc = TIMELINES[artifact.slug];
  if (!doc) notFound();
  const slideshow = doc.slideshowSlug
    ? getArtifact(doc.slideshowSlug)
    : undefined;

  return (
    <main className="mx-auto min-h-screen max-w-5xl px-6 py-10 md:py-16">
      <div className="flex items-center justify-between gap-4">
        <Link
          href="/artifacts"
          className="inline-flex items-center gap-2 text-sm text-text-muted hover:text-text-primary"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Artifacts library
        </Link>
        <span className="inline-flex items-center gap-3 text-base font-bold text-text-primary">
          <BrandMark size={28} className="text-accent-red" />
          {BRAND.identity.show_name}
        </span>
      </div>
      <p className="mt-10 font-mono text-sm uppercase tracking-wide text-text-muted">
        {doc.compiledLabel}
      </p>
      <h1 className="mt-2 text-balance text-4xl font-bold text-text-primary md:text-5xl">
        {doc.heading}
      </h1>
      <p className="mt-4 max-w-2xl text-lg text-text-secondary">{doc.intro}</p>
      <div className="mt-10">
        <TimelineArtifact
          doc={doc}
          slideshowHref={slideshow ? `/artifacts/${slideshow.slug}` : undefined}
        />
      </div>
      <footer className="mt-16 flex items-center justify-between gap-4 border-t border-surface-border pt-6">
        <p className="text-sm text-text-muted">
          {BRAND.identity.show_name} · {BRAND.identity.baseline}
        </p>
        <BrandMark size={48} className="text-accent-red" />
      </footer>
    </main>
  );
}
