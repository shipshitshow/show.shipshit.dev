import { Suspense } from 'react';
import { DashboardClient } from '@/components/DashboardClient';
import { AnalyticsContentSkeleton } from '@/components/PageSkeletons';
import type { AccountId } from '@/lib/accounts';

export function AnalyticsPage({ account }: { account?: AccountId }) {
  return (
    <div className="px-6 py-8 max-w-7xl mx-auto">
      <Suspense fallback={<AnalyticsContentSkeleton />}>
        <DashboardClient account={account} />
      </Suspense>
    </div>
  );
}
