/**
 * Studio CLI: stages finished 45–90s Shorts from an episode's `out/shorts/`
 * folder to Genfeed via `request_media_upload` -> presigned PUT ->
 * `complete_media_upload`.
 *
 * Vault rules enforced:
 * - Long-form videos NEVER go to Genfeed (refuses files > 100 MB or under `out/video/`).
 * - `--dry-run` by default; pass `--upload` to actually transfer media.
 * - Never publishes or resolves approvals.
 *
 * Usage:
 *   bun run --cwd apps/app genfeed:stage <path/to/out/shorts> [--upload]
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { callGenfeedTool, isGenfeedConfigured } from '@/lib/genfeed/client';

const MAX_SHORT_BYTES = 100 * 1024 * 1024; // 100 MB safety ceiling for Shorts

interface StagedShort {
  bytes: number;
  file: string;
  slug: string;
  title: string;
}

function collectShorts(shortsRoot: string): StagedShort[] {
  const results: StagedShort[] = [];
  for (const entry of readdirSync(shortsRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const videoFile = path.join(shortsRoot, entry.name, 'final', 'video.mp4');
    if (!existsSync(videoFile)) continue;
    const stats = statSync(videoFile);
    if (stats.size > MAX_SHORT_BYTES) {
      throw new Error(
        `Refusing ${entry.name}: ${(stats.size / 1024 / 1024).toFixed(1)} MB exceeds 100 MB Shorts limit (long videos never go to Genfeed).`,
      );
    }
    const titleFile = path.join(shortsRoot, entry.name, 'final', 'title.txt');
    const title = existsSync(titleFile)
      ? readFileSync(titleFile, 'utf8').trim()
      : entry.name;
    results.push({
      bytes: stats.size,
      file: videoFile,
      slug: entry.name,
      title,
    });
  }
  return results.sort((a, b) => a.slug.localeCompare(b.slug));
}

async function main() {
  const args = process.argv.slice(2);
  const upload = args.includes('--upload');
  const dirArg = args.find((a) => !a.startsWith('--'));

  if (!dirArg) {
    console.error(
      'Usage: bun run --cwd apps/app genfeed:stage <path/to/out/shorts> [--upload]',
    );
    process.exit(1);
  }

  const resolved = path.resolve(dirArg);
  if (resolved.includes('/out/video')) {
    console.error('Vault rule: long-form videos never go to Genfeed.');
    process.exit(1);
  }

  const shorts = collectShorts(resolved);
  console.log(
    JSON.stringify({ count: shorts.length, shorts, upload }, null, 2),
  );

  if (!upload) {
    console.log(
      'Dry run only. Pass --upload with GENFEED_API_KEY set to stage.',
    );
    return;
  }

  if (!isGenfeedConfigured()) {
    console.error('GENFEED_API_KEY is not set.');
    process.exit(1);
  }

  for (const item of shorts) {
    const filename = `${item.slug}.mp4`;
    const req = await callGenfeedTool<{
      assetId?: string;
      uploadUrl?: string;
      url?: string;
    }>('request_media_upload', {
      contentType: 'video/mp4',
      filename,
      sizeBytes: item.bytes,
    });

    const uploadUrl = req.uploadUrl ?? req.url;
    if (!uploadUrl || !req.assetId) {
      throw new Error(
        `Genfeed did not return uploadUrl/assetId for ${filename}`,
      );
    }

    const put = await fetch(uploadUrl, {
      body: readFileSync(item.file),
      headers: { 'Content-Type': 'video/mp4' },
      method: 'PUT',
    });
    if (!put.ok) {
      throw new Error(`Presigned upload failed for ${filename}: ${put.status}`);
    }

    const done = await callGenfeedTool('complete_media_upload', {
      assetId: req.assetId,
    });
    console.log(`Staged ${item.slug} -> asset ${req.assetId}`, done);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
