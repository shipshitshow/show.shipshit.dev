/** Replay file in, captioned clip and post text out. Publishes nothing. */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import {
  buildSelectionPrompt,
  clipCaptions,
  parseWhisperWords,
  resolveSelection,
  SELECTION_SCHEMA,
  type Selection,
  type Sentence,
  splitSentences,
  type Word,
} from './selection';

const REPO_ROOT = path.resolve(import.meta.dir, '../../../../..');
const FFMPEG =
  process.env.FFMPEG_PATH ?? '/opt/homebrew/opt/ffmpeg-full/bin/ffmpeg';
const FFPROBE = path.join(path.dirname(FFMPEG), 'ffprobe');
// dual.py needs a Python that has Pillow.
const PYTHON = process.env.PYTHON_PATH ?? '/usr/local/bin/python3';
const WHISPER_MODEL =
  process.env.WHISPER_MODEL_PATH ??
  path.join(homedir(), '.cache/whisper/ggml-small.en.bin');
const PICK_MODEL = process.env.LIVE_CLIP_MODEL ?? 'claude-sonnet-5-5';
const PICK_ATTEMPTS = 2;

export interface ProducedClip extends Selection {
  video: string;
}

/** Runs at low priority: the stream on the same machine comes first. */
async function run(
  command: string[],
  { stdin = '', timeoutMs = 180_000 } = {},
): Promise<string> {
  const child = Bun.spawn(['nice', '-n', '10', ...command], {
    stderr: 'pipe',
    stdin: new Blob([stdin]),
    stdout: 'pipe',
    timeout: timeoutMs,
  });
  const [stdout, stderr, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  if (code !== 0)
    throw new Error(
      `${path.basename(command[0])} failed: ${(stderr || stdout).trim().slice(-400)}`,
    );
  return stdout;
}

async function probeDuration(file: string): Promise<number> {
  const seconds = Number(
    await run([
      FFPROBE,
      ...['-v', 'error', '-show_entries', 'format=duration'],
      ...['-of', 'csv=p=0', file],
    ]),
  );
  if (!(seconds > 0)) throw new Error('The replay file has no duration.');
  return seconds;
}

async function transcribe(replay: string, work: string): Promise<Word[]> {
  const wav = path.join(work, 'audio.wav');
  const out = path.join(work, 'transcript');
  await run([
    FFMPEG,
    ...['-v', 'error', '-y', '-i', replay, '-map', '0:a:0'],
    ...['-ac', '1', '-ar', '16000', wav],
  ]);
  await run([
    'whisper-cli',
    ...['-m', WHISPER_MODEL, '-f', wav, '-l', 'en'],
    ...['-ml', '1', '-sow', '-oj', '-of', out, '-np'],
  ]);
  return parseWhisperWords(JSON.parse(await readFile(`${out}.json`, 'utf8')));
}

async function askClaude(prompt: string): Promise<unknown> {
  const stdout = await run(
    [
      'claude',
      ...['-p', '--model', PICK_MODEL, '--output-format', 'json'],
      ...['--json-schema', JSON.stringify(SELECTION_SCHEMA)],
      // No tools, servers, settings or history: it only reads the transcript.
      ...['--tools', '', '--strict-mcp-config', '--setting-sources', ''],
      '--no-session-persistence',
    ],
    { stdin: prompt, timeoutMs: 90_000 },
  );
  return (JSON.parse(stdout) as { structured_output?: unknown })
    .structured_output;
}

export async function choose(
  sentences: Sentence[],
  words: Word[],
  duration: number,
  ask: (prompt: string) => Promise<unknown> = askClaude,
): Promise<Selection> {
  const prompt = buildSelectionPrompt(sentences);
  let problem = '';
  for (let attempt = 0; attempt < PICK_ATTEMPTS; attempt += 1) {
    const answer = await ask(
      problem
        ? `${prompt}\n\nYour previous answer was rejected: ${problem} Choose again.`
        : prompt,
    );
    try {
      return resolveSelection(answer, sentences, words, duration);
    } catch (error) {
      problem = (error as Error).message;
    }
  }
  throw new Error(`No usable moment was picked: ${problem}`);
}

export async function produceClip(
  replay: string,
  folder: string,
  onStep: (step: string) => void,
): Promise<ProducedClip> {
  const work = path.join(folder, 'work');
  await mkdir(work, { recursive: true });

  onStep('Listening');
  const [duration, words] = await Promise.all([
    probeDuration(replay),
    transcribe(replay, work),
  ]);
  const sentences = splitSentences(words);
  if (!sentences.length) throw new Error('No speech in the replay.');

  onStep('Picking the moment');
  const selection = await choose(sentences, words, duration);

  onStep('Editing');
  const cut = path.join(work, 'cut.mp4');
  const captions = path.join(work, 'captions.json');
  await Promise.all([
    writeFile(captions, JSON.stringify(clipCaptions(words, selection))),
    run([
      FFMPEG,
      ...['-v', 'error', '-y', '-ss', selection.start.toFixed(3)],
      ...['-i', replay, '-t', (selection.end - selection.start).toFixed(3)],
      ...['-map', '0:v:0', '-map', '0:a:0'],
      ...['-vf', 'scale=1920:1080', '-c:v', 'h264_videotoolbox', '-b:v', '16M'],
      ...['-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000'],
      cut,
    ]),
  ]);
  await run([
    PYTHON,
    path.join(REPO_ROOT, 'editing/scripts/render/dual.py'),
    cut,
    ...['--captions', captions, '--out', folder, '--name', 'clip'],
    ...['--profile', 'landscape', '--ffmpeg', FFMPEG, '--ffprobe', FFPROBE],
  ]);
  const clip = { ...selection, video: path.join(folder, 'clip-x.mp4') };
  await writeFile(
    path.join(folder, 'clip.json'),
    `${JSON.stringify({ ...clip, video: 'clip-x.mp4' }, null, 2)}\n`,
  );
  return clip;
}
