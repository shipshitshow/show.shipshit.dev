import { Button } from '@shipshitshow/ui';
import Link from 'next/link';
import { vincentConnectPath } from '@/lib/accounts';
import { logError } from '@/lib/logger';
import { getYouTubeAuthStatus } from '@/lib/youtube/token';

async function needsSignIn(): Promise<boolean> {
  try {
    return !(await getYouTubeAuthStatus('vincent')).connected;
  } catch (error) {
    // Google unreachable is not a missing sign-in: let the page report it.
    logError('vincent.auth_status_failed', error);
    return false;
  }
}

/** The page, or the way to connect the channel when it has no working token. */
export async function VincentConnected({
  children,
  next,
}: {
  children: React.ReactNode;
  /** Page to come back to after the Google sign-in. */
  next: string;
}) {
  if (!(await needsSignIn())) return children;
  return (
    <div className="mx-auto max-w-7xl px-6 py-8">
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed border-surface-border bg-surface-card/40 p-10 text-center">
        <div className="space-y-1">
          <h1 className="text-sm font-medium text-text-primary">
            @vincentshipsit is not connected
          </h1>
          <p className="text-xs text-text-muted">
            Sign in with Google and pick that channel to see its stats, uploads
            and comments.
          </p>
        </div>
        <Button asChild variant="accent">
          <Link href={vincentConnectPath(next)}>Connect YouTube</Link>
        </Button>
      </div>
    </div>
  );
}
