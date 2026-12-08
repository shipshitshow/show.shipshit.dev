import type { Metadata } from 'next';
import { GrowthReviewClient } from '@/components/GrowthReviewClient';

export const metadata: Metadata = { title: 'Growth - Ship Sh*t Show' };

export default function GrowthReviewPage() {
  return (
    <div className="mx-auto max-w-7xl px-6 py-8">
      <GrowthReviewClient />
    </div>
  );
}
