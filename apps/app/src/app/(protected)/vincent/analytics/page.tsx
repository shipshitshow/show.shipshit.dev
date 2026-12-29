import type { Metadata } from 'next';
import { AnalyticsPage } from '@/components/AnalyticsPage';
import { VincentConnected } from '@/components/vincent/VincentConnected';
import { requireVincentPage } from '@/lib/producer-auth';

export const metadata: Metadata = { title: 'Analytics - Vincent Ships It' };

export default async function VincentAnalyticsPage() {
  await requireVincentPage();
  return (
    <VincentConnected next="/vincent/analytics">
      <AnalyticsPage account="vincent" />
    </VincentConnected>
  );
}
