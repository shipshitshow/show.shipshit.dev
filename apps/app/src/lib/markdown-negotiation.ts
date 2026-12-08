const TALKING_POINTS_SINGLE_SLUG = /^\/talking-points\/([^/]+)$/;

function parseQuality(rawParams: string[]): number {
  for (const param of rawParams) {
    const [key, value] = param.split('=').map((part) => part.trim());
    if (key?.toLowerCase() !== 'q') continue;
    const parsed = Number.parseFloat(value ?? '');
    if (Number.isNaN(parsed)) return 0;
    return Math.max(0, Math.min(1, parsed));
  }
  return 1;
}

/**
 * True when the client explicitly asks for `text/markdown` at least as strongly
 * as `text/html`. Browsers sending `text/html` or wildcard Accept headers stay HTML.
 */
export function prefersMarkdown(acceptHeader: string | null): boolean {
  if (!acceptHeader) return false;

  let markdownQ = -1;
  let htmlQ = -1;

  for (const entry of acceptHeader.split(',')) {
    const parts = entry
      .split(';')
      .map((part) => part.trim())
      .filter(Boolean);
    const mediaType = parts[0]?.toLowerCase();
    if (!mediaType) continue;

    const q = parseQuality(parts.slice(1));
    if (mediaType === 'text/markdown') {
      markdownQ = Math.max(markdownQ, q);
    } else if (mediaType === 'text/html') {
      htmlQ = Math.max(htmlQ, q);
    }
  }

  return markdownQ > 0 && markdownQ >= htmlQ;
}

/**
 * When an agent requests `/talking-points/<slug>` with `Accept: text/markdown`,
 * rewrite internally to `/talking-points/<slug>/llms.txt`.
 */
export function resolveTalkingPointsMarkdownRewrite(
  pathname: string,
  acceptHeader: string | null,
): string | null {
  if (!prefersMarkdown(acceptHeader)) return null;
  const match = pathname.match(TALKING_POINTS_SINGLE_SLUG);
  if (!match) return null;
  return `/talking-points/${match[1]}/llms.txt`;
}
