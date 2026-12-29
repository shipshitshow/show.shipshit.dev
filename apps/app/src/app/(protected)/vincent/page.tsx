import { redirect } from 'next/navigation';
import { requireVincentPage } from '@/lib/producer-auth';

export default async function VincentPage() {
  await requireVincentPage();
  redirect('/vincent/analytics');
}
