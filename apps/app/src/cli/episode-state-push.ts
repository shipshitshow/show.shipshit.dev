/**
 * Syncs an episode's Studio folder state (`episode.json` / final exports)
 * into show.shipshit.dev's Episode Production Gate Tracker.
 *
 * Usage:
 *   bun run --cwd apps/app episode:push 2026-12-08 /path/to/episode.json [--commit]
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type {
  ProductionGateKey,
  ProductionGateStatus,
} from '@/lib/episode-production';
import { updateEpisodeProduction } from '@/lib/episode-production-store';

interface EpisodeJson {
  youtube?: {
    livestream?: string;
    shorts?: Record<string, string>;
    video?: string;
  };
}

function inferGatesFromFolder(
  episodeDir: string,
  episodeJson: EpisodeJson,
): Partial<Record<ProductionGateKey, ProductionGateStatus>> {
  const gates: Partial<Record<ProductionGateKey, ProductionGateStatus>> = {};
  const hasTranscript = existsSync(
    path.join(episodeDir, 'raw', 'transcript.txt'),
  );
  const hasRecapFinal = existsSync(
    path.join(episodeDir, 'out', 'video', 'final', 'video.mp4'),
  );
  const hasShortsDir = existsSync(path.join(episodeDir, 'out', 'shorts'));

  if (hasTranscript) gates.grade_asr = 'ready';
  if (hasRecapFinal) gates.recap = 'ready';
  if (hasShortsDir) gates.sample_short = 'ready';
  if (
    episodeJson.youtube?.video ||
    Object.keys(episodeJson.youtube?.shorts ?? {}).length > 0
  ) {
    gates.private_upload = 'ready';
  }
  return gates;
}

async function main() {
  const args = process.argv.slice(2);
  const commit = args.includes('--commit');
  const positional = args.filter((a) => !a.startsWith('--'));
  const [date, episodeJsonPath] = positional;

  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !episodeJsonPath) {
    console.error(
      'Usage: bun run --cwd apps/app episode:push <YYYY-MM-DD> <path/to/episode.json> [--commit]',
    );
    process.exit(1);
  }

  const resolved = path.resolve(episodeJsonPath);
  const raw = readFileSync(resolved, 'utf8');
  const parsed = JSON.parse(raw) as EpisodeJson;
  const gates = inferGatesFromFolder(path.dirname(resolved), parsed);

  console.log(
    JSON.stringify(
      { commit, date, inferredGates: gates, source: resolved },
      null,
      2,
    ),
  );

  if (!commit) {
    console.log('Dry run only. Pass --commit to write to producer storage.');
    return;
  }

  const saved = await updateEpisodeProduction(date, { gates });
  console.log(
    `Updated production gates for ${saved.date} at ${saved.updatedAt}`,
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
