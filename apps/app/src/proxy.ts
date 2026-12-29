import { clerkMiddleware } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { accountForPath } from '@/lib/accounts';
import { resolveTalkingPointsMarkdownRewrite } from '@/lib/markdown-negotiation';
import {
  classifyPath,
  denialPath,
  evaluateProducerAccess,
  evaluateVincentAccess,
  producerDenial,
} from '@/lib/producer-access';

export default clerkMiddleware(async (auth, req) => {
  if (classifyPath(req.nextUrl.pathname) === 'public') {
    const isReadMethod = req.method === 'GET' || req.method === 'HEAD';
    const isNextInternal =
      req.headers.has('rsc') || req.headers.has('next-router-prefetch');
    if (isReadMethod && !isNextInternal) {
      const markdownPath = resolveTalkingPointsMarkdownRewrite(
        req.nextUrl.pathname,
        req.headers.get('accept'),
      );
      if (markdownPath) {
        const rewriteUrl = req.nextUrl.clone();
        rewriteUrl.pathname = markdownPath;
        const response = NextResponse.rewrite(rewriteUrl);
        response.headers.set('Vary', 'Accept');
        return response;
      }
    }
    return;
  }
  const { userId } = await auth();
  const access =
    accountForPath(req.nextUrl.pathname) === 'vincent'
      ? evaluateVincentAccess(userId)
      : evaluateProducerAccess(userId);
  if (access.ok) return;

  if (req.nextUrl.pathname.startsWith('/api/')) {
    const { code, error, status } = producerDenial(access.reason);
    return NextResponse.json(
      { code, error },
      { headers: { 'Cache-Control': 'no-store' }, status },
    );
  }

  const redirectUrl = new URL(denialPath(access.reason), req.url);
  if (access.reason === 'signed_out') {
    redirectUrl.searchParams.set('redirect_url', req.url);
  }
  return NextResponse.redirect(redirectUrl, 307);
});

export const config = {
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
    '/__clerk/(.*)',
  ],
};
