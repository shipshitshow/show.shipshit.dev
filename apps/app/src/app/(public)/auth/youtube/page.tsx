import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { accountForChannel } from '@/lib/accounts';
import { requireProducerPage, requireVincentPage } from '@/lib/producer-auth';

export const metadata: Metadata = {
  description: 'Authenticate with YouTube for Ship Sh*t Show.',
  title: 'YouTube Auth - Ship Sh*t Show',
};

import { YouTubeAuthContentSkeleton } from '@/components/PageSkeletons';
import { QueryProvider } from '@/components/QueryProvider';
import { YouTubeAuthPageClient } from '@/components/YouTubeAuthPageClient';
import { isYouTubeAuthEnabled } from '@/lib/dev-tools';

export default async function YouTubeAuthPage({
  searchParams,
}: {
  searchParams: Promise<{ channel?: string | string[] }>;
}) {
  const { channel } = await searchParams;
  const label = Array.isArray(channel) ? channel[0] : channel;
  if (accountForChannel(label ?? '') === 'vincent') await requireVincentPage();
  else await requireProducerPage();
  if (!isYouTubeAuthEnabled()) {
    notFound();
  }

  return (
    <QueryProvider>
      <Suspense fallback={<YouTubeAuthContentSkeleton />}>
        <YouTubeAuthPageClient />
      </Suspense>
    </QueryProvider>
  );
}
