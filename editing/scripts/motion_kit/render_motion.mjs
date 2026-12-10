#!/usr/bin/env node
/**
 * Render a Ship Sh*t Show motion_kit JSON spec using parallel Playwright workers.
 * Supports:
 *   - Transparent alpha .mov (ProRes 4444 or QuickTime RLE) for behind-host mattes / overlays
 *   - Transparent alpha .webm (VP9 alpha)
 *   - H.264 .mp4 preview/cutaway on brand charcoal #0D0D0D
 *   - Direct PNG sequence (--png-dir) for solo.py / mix.py (f%05d.png)
 *
 * Usage:
 *   node render_motion.mjs --spec beats.json --out anim.mov
 *     [--fps 30|60] [--codec qtrle|prores|webm|mp4] [--workers 4]
 *     [--windows windows.json] [--png-dir frames_dir] [--fonts-dir dir]
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

export function loadPlaywright() {
  const candidates = [
    process.env.PLAYWRIGHT_CORE,
    'playwright-core',
    path.join(
      os.homedir(),
      'content/brands/shipshitshow/_assets/outro/src/node_modules/playwright-core',
    ),
  ].filter(Boolean);
  for (const mod of candidates) {
    try {
      return require(mod);
    } catch {
      // keep searching
    }
  }
  throw new Error(
    'playwright-core not found (set PLAYWRIGHT_CORE or install playwright-core)',
  );
}

export function findChrome() {
  if (process.env.CHROME && fs.existsSync(process.env.CHROME)) {
    return process.env.CHROME;
  }
  const cache = path.join(os.homedir(), 'Library/Caches/ms-playwright');
  if (fs.existsSync(cache)) {
    const dirs = fs.readdirSync(cache).sort().reverse();
    // Prefer headless shell (fast, no GUI dock bounce), then full Chromium
    for (const dir of dirs) {
      if (!dir.startsWith('chromium_headless_shell-')) continue;
      for (const sub of fs.readdirSync(path.join(cache, dir))) {
        const p = path.join(cache, dir, sub, 'chrome-headless-shell');
        if (fs.existsSync(p)) return p;
      }
    }
    for (const dir of dirs) {
      if (!dir.startsWith('chromium-')) continue;
      for (const rel of [
        'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
        'chrome-mac/Chromium.app/Contents/MacOS/Chromium',
      ]) {
        const p = path.join(cache, dir, rel);
        if (fs.existsSync(p)) return p;
      }
    }
  }
  for (const app of [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  ]) {
    if (fs.existsSync(app)) return app;
  }
  return undefined;
}

export function findFfmpeg() {
  for (const cand of [
    process.env.FFMPEG,
    '/opt/homebrew/opt/ffmpeg-full/bin/ffmpeg',
    'ffmpeg',
  ]) {
    if (cand && (cand === 'ffmpeg' || fs.existsSync(cand))) return cand;
  }
  return 'ffmpeg';
}

export function defaultFontsDir() {
  const root =
    process.env.SHIPSHITSHOW_CONTENT_ROOT ||
    path.join(os.homedir(), 'content/brands/shipshitshow');
  const cand = path.join(root, '_assets/fonts');
  return fs.existsSync(cand) ? cand : undefined;
}

function parseArgs(argv) {
  const args = { codec: 'prores', workers: 4 };
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--spec') args.spec = argv[++i];
    else if (k === '--out') args.out = argv[++i];
    else if (k === '--fps') args.fps = Number(argv[++i]);
    else if (k === '--codec') args.codec = argv[++i];
    else if (k === '--workers') args.workers = Math.max(1, Number(argv[++i]) || 4);
    else if (k === '--windows') args.windows = argv[++i];
    else if (k === '--png-dir') args.pngDir = argv[++i];
    else if (k === '--fonts-dir') args.fontsDir = argv[++i];
  }
  if (!args.spec || (!args.out && !args.pngDir)) {
    console.error(
      'Usage: node render_motion.mjs --spec beats.json (--out anim.mov | --png-dir dir) [--fps 30|60] [--codec prores|qtrle|webm|mp4] [--workers 4] [--windows windows.json] [--fonts-dir dir]',
    );
    process.exit(2);
  }
  return args;
}

export function dimsFor(format) {
  if (format === '9x16') return { height: 1920, width: 1080 };
  if (format === 'card') return { height: 280, width: 460 };
  return { height: 1080, width: 1920 };
}

export function activeWindows(beats) {
  const sorted = [...(beats || [])]
    .map((b) => [Number(b.a), Number(b.b)])
    .filter(([a, b]) => b > a)
    .sort((x, y) => x[0] - y[0]);
  const merged = [];
  for (const [a, b] of sorted) {
    if (merged.length && a <= merged[merged.length - 1][1] + 1e-3) {
      merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], b);
    } else {
      merged.push([Number(a.toFixed(3)), Number(b.toFixed(3))]);
    }
  }
  return merged;
}

function isFrameActive(t, beats) {
  for (const bt of beats || []) {
    if (t >= bt.a && t < bt.b) return true;
  }
  return false;
}

function buildFfmpegArgs(codec, fps, outPath, width, height) {
  const base = [
    '-y',
    '-hide_banner',
    '-loglevel',
    'error',
    '-f',
    'image2pipe',
    '-vcodec',
    'png',
    '-framerate',
    String(fps),
    '-i',
    '-',
  ];
  if (codec === 'mp4') {
    return [
      ...base,
      '-filter_complex',
      `color=c=0x0D0D0D:s=${width}x${height}:r=${fps}[bg];[bg][0:v]overlay=shortest=1:format=auto,format=yuv420p[v]`,
      '-map',
      '[v]',
      '-c:v',
      'libx264',
      '-crf',
      '16',
      '-preset',
      'fast',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      '-r',
      String(fps),
      outPath,
    ];
  }
  if (codec === 'webm') {
    return [
      ...base,
      '-c:v',
      'libvpx-vp9',
      '-pix_fmt',
      'yuva420p',
      '-auto-alt-ref',
      '0',
      '-crf',
      '20',
      '-b:v',
      '0',
      '-cpu-used',
      '4',
      '-r',
      String(fps),
      outPath,
    ];
  }
  if (codec === 'qtrle') {
    return [...base, '-c:v', 'qtrle', '-pix_fmt', 'argb', '-r', String(fps), outPath];
  }
  // Default: ProRes 4444 alpha (.mov)
  return [
    ...base,
    '-c:v',
    'prores_ks',
    '-profile:v',
    '4444',
    '-pix_fmt',
    'yuva444p10le',
    '-vendor',
    'apl0',
    '-r',
    String(fps),
    outPath,
  ];
}

async function main() {
  const t0 = Date.now();
  const args = parseArgs(process.argv);
  const spec = JSON.parse(fs.readFileSync(args.spec, 'utf8'));
  const fmt = spec.format || '16x9';
  const dims = dimsFor(fmt);
  spec.width = spec.width || dims.width;
  spec.height = spec.height || dims.height;
  spec.fontsDir = args.fontsDir || spec.fontsDir || defaultFontsDir();
  const fps = args.fps || Number(spec.fps) || (fmt === '16x9' ? 60 : 30);
  const dur = Number(
    spec.duration || Math.max(0, ...(spec.beats || []).map((b) => Number(b.b || 0))),
  );
  const totalFrames = Math.max(1, Math.round(dur * fps));

  let ff = null;
  let ffExit = Promise.resolve(0);
  if (args.out) {
    fs.mkdirSync(path.dirname(path.resolve(args.out)), { recursive: true });
    ff = spawn(
      findFfmpeg(),
      buildFfmpegArgs(args.codec, fps, args.out, spec.width, spec.height),
      { stdio: ['pipe', 'inherit', 'inherit'] },
    );
    ffExit = new Promise((resolve) => ff.on('close', resolve));
  }
  if (args.pngDir) {
    fs.mkdirSync(args.pngDir, { recursive: true });
  }

  const { chromium } = loadPlaywright();
  const browser = await chromium.launch({
    args: ['--force-color-profile=srgb'],
    executablePath: findChrome(),
    headless: true,
  });

  // Spin up parallel worker pages
  const workerCount = Math.min(args.workers, totalFrames);
  const pages = [];
  for (let w = 0; w < workerCount; w++) {
    const ctx = await browser.newContext({
      deviceScaleFactor: 1,
      viewport: { height: spec.height, width: spec.width },
    });
    const page = await ctx.newPage();
    page.on('pageerror', (err) => {
      console.error('motion_kit pageerror:', err.message);
      process.exitCode = 1;
    });
    await page.goto(`file://${path.join(__dirname, 'kit.html')}`, {
      waitUntil: 'load',
    });
    await page.evaluate((s) => window.initKit(s), spec);
    await page.evaluate(() => document.fonts.ready);
    pages.push(page);
  }

  // Cache one blank transparent PNG so inactive frames skip Chromium entirely
  await pages[0].evaluate(() => window.renderAt(-1));
  const emptyPng = await pages[0].screenshot({ omitBackground: true });

  const writeFrame = (buf) =>
    new Promise((resolve, reject) => {
      if (!ff) return resolve();
      if (ff.stdin.write(buf)) return resolve();
      const onDrain = () => {
        ff.stdin.off('error', onErr);
        resolve();
      };
      const onErr = (err) => {
        ff.stdin.off('drain', onDrain);
        reject(err);
      };
      ff.stdin.once('drain', onDrain);
      ff.stdin.once('error', onErr);
    });

  let rendered = 0;
  const batchSize = workerCount * 4;
  for (let start = 0; start < totalFrames; start += batchSize) {
    const end = Math.min(totalFrames, start + batchSize);
    const activeIndices = [];
    for (let i = start; i < end; i++) {
      if (isFrameActive(i / fps, spec.beats)) activeIndices.push(i);
    }

    // Render active frames in this batch in parallel across worker pages
    const renderedMap = new Map();
    if (activeIndices.length) {
      const queue = [...activeIndices];
      await Promise.all(
        pages.map(async (page) => {
          while (queue.length) {
            const idx = queue.shift();
            const t = idx / fps;
            const on = await page.evaluate((ts) => window.renderAt(ts), t);
            const buf = on
              ? await page.screenshot({ omitBackground: true })
              : emptyPng;
            renderedMap.set(idx, buf);
          }
        }),
      );
      rendered += activeIndices.length;
    }

    // Emit frames strictly in order (0-indexed f00000.png matches solo.py / mix.py -start_number 0)
    for (let i = start; i < end; i++) {
      const png = renderedMap.get(i) || emptyPng;
      if (args.pngDir) {
        const fname = `f${String(i).padStart(5, '0')}.png`;
        fs.writeFileSync(path.join(args.pngDir, fname), png);
      }
      if (ff) await writeFrame(png);
    }
  }

  if (ff) ff.stdin.end();
  await browser.close();

  const exitCode = await ffExit;
  if (exitCode !== 0) {
    throw new Error(`ffmpeg exited with code ${exitCode}`);
  }

  const wins = activeWindows(spec.beats);
  const winPath =
    args.windows ||
    (args.out
      ? `${args.out.replace(/\.[^.]+$/, '')}.windows.json`
      : path.join(args.pngDir, 'windows.json'));
  fs.writeFileSync(winPath, `${JSON.stringify(wins, null, 2)}\n`);
  const elapsed = ((Date.now() - t0) / 1000).toFixed(2);
  console.log(
    `rendered ${args.out || args.pngDir}: ${totalFrames} frames (${rendered} active) at ${fps} fps (${workerCount} workers) in ${elapsed}s -> windows ${winPath}`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
