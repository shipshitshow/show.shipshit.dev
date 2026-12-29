import type { Metadata } from 'next';
import { VincentConnected } from '@/components/vincent/VincentConnected';
import {
  type UploadsSearchParams,
  VincentUploads,
} from '@/components/vincent/VincentUploads';
import { requireVincentPage } from '@/lib/producer-auth';

export const metadata: Metadata = { title: 'Uploads - Vincent Ships It' };

export default async function VincentUploadsPage({
  searchParams,
}: {
  searchParams: Promise<UploadsSearchParams>;
}) {
  await requireVincentPage();
  return (
    <VincentConnected next="/vincent/uploads">
      <VincentUploads searchParams={await searchParams} />
    </VincentConnected>
  );
}
