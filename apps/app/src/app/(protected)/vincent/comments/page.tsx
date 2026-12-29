import type { Metadata } from 'next';
import { CommentsView } from '@/components/comments/CommentsView';
import { VincentConnected } from '@/components/vincent/VincentConnected';
import { requireVincentPage } from '@/lib/producer-auth';

export const metadata: Metadata = { title: 'Comments - Vincent Ships It' };

export default async function VincentCommentsPage() {
  await requireVincentPage();
  return (
    <VincentConnected next="/vincent/comments">
      <div className="h-full min-h-0 overflow-hidden">
        <CommentsView account="vincent" />
      </div>
    </VincentConnected>
  );
}
