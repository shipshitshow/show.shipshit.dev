import { SidebarStateProvider } from '@/components/livestreams/SidebarStateContext';
import { ProductionShell } from '@/components/ProductionShell';
import { QueryProvider } from '@/components/QueryProvider';
import { evaluateVincentAccess } from '@/lib/producer-access';
import { requireProducerPage } from '@/lib/producer-auth';
export default async function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const userId = await requireProducerPage();
  return (
    <QueryProvider>
      <SidebarStateProvider canSwitchAccount={evaluateVincentAccess(userId).ok}>
        <ProductionShell>{children}</ProductionShell>
      </SidebarStateProvider>
    </QueryProvider>
  );
}
