#!/usr/bin/env node
/**
 * Render a Ship Sh*t Show motion_kit JSON spec directly to a transparent alpha .mov
 * (piping PNG frames straight into ffmpeg — zero 2,000-PNG disk bloat!).
 *
 * Usage:
 *   node render_motion.mjs --spec beats.json --out anim.mov [--fps 30|60] [--codec qtrle|prores] [--windows windows.json]
 *
 * beat spec JSON:
 *   {
 *     "format": "16x9" | "9x16" | "card",
 *     "duration": 45.0,
 *     "fps": 30,
 *     "beats": [
 *       { "kind": "stat_counter", "a": 1.0, "b": 4.5, "eyebrow": "BITCOIN", "from": 0, "to": -40, "suffix": "%", "accent": "red" }
 *     ]
 *   }
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

function loadPlaywright() {
  const candidates = [
    process.env.PLAYWRIGHT_CORE,
    "playwright-core",
    path.join(os.homedir(), "content/brands/shipshitshow/_assets/outro/src/node_modules/playwright-core"),
  ].filter(Boolean);
  for (const mod of candidates) {
    try {
      return require(mod);
    } catch {
      // keep searching
    }
  }
  throw new Error("playwright-core not found (set PLAYWRIGHT_CORE or install playwright-core)");
}

function findChrome() {
  if (process.env.CHROME && fs.existsSync(process.env.CHROME)) return process.env.CHROME;
  const cache = path.join(os.homedir(), "Library/Caches/ms-playwright");
  if (fs.existsSync(cache)) {
    for (const dir of fs.readdirSync(cache).sort().reverse()) {
      if (!dir.startsWith("chromium-")) continue;
      for (const rel of [
        "chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing",
        "chrome-mac/Chromium.app/Contents/MacOS/Chromium",
      ]) {
        const p = path.join(cache, dir, rel);
        if (fs.existsSync(p)) return p;
      }
    }
  }
  for (const app of [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
  ]) {
    if (fs.existsSync(app)) return app;
  }
  return undefined;
}

function findFfmpeg() {
  for (const cand of [process.env.FFMPEG, "/opt/homebrew/opt/ffmpeg-full/bin/ffmpeg", "ffmpeg"]) {
    if (cand && (cand === "ffmpeg" || fs.existsSync(cand))) return cand;
  }
  return "ffmpeg";
}

function parseArgs(argv) {
  const args = { codec: "qtrle" };
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    if (k === "--spec") args.spec = argv[++i];
    else if (k === "--out") args.out = argv[++i];
    else if (k === "--fps") args.fps = Number(argv[++i]);
    else if (k === "--codec") args.codec = argv[++i];
    else if (k === "--windows") args.windows = argv[++i];
  }
  if (!args.spec || !args.out) {
    console.error("Usage: node render_motion.mjs --spec beats.json --out anim.mov [--fps 30|60] [--codec qtrle|prores] [--windows windows.json]");
    process.exit(2);
  }
  return args;
}

function dimsFor(format) {
  if (format === "9x16") return { width: 1080, height: 1920 };
  if (format === "card") return { width: 460, height: 280 };
  return { width: 1920, height: 1080 };
}

function activeWindows(beats) {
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

async function main() {
  const args = parseArgs(process.argv);
  const spec = JSON.parse(fs.readFileSync(args.spec, "utf8"));
  const fmt = spec.format || "16x9";
  const dims = dimsFor(fmt);
  spec.width = spec.width || dims.width;
  spec.height = spec.height || dims.height;
  const fps = args.fps || Number(spec.fps) || (fmt === "16x9" ? 60 : 30);
  const dur = Number(spec.duration || Math.max(0, ...(spec.beats || []).map((b) => Number(b.b || 0))));
  const totalFrames = Math.max(1, Math.round(dur * fps));

  fs.mkdirSync(path.dirname(path.resolve(args.out)), { recursive: true });
  const codecArgs = args.codec === "prores"
    ? ["-c:v", "prores_ks", "-profile:v", "4444", "-pix_fmt", "yuva444p10le"]
    : ["-c:v", "qtrle", "-pix_fmt", "argb"];

  const ff = spawn(findFfmpeg(), [
    "-y", "-hide_banner", "-loglevel", "error",
    "-f", "image2pipe", "-vcodec", "png", "-framerate", String(fps), "-i", "-",
    ...codecArgs,
    "-r", String(fps),
    args.out,
  ], { stdio: ["pipe", "inherit", "inherit"] });

  const { chromium } = loadPlaywright();
  const browser = await chromium.launch({ executablePath: findChrome() });
  const page = await browser.newPage({ viewport: { width: spec.width, height: spec.height }, deviceScaleFactor: 1 });
  await page.goto(`file://${path.join(__dirname, "kit.html")}`);
  await page.evaluate((s) => window.initKit(s), spec);

  // Cache one blank transparent PNG so empty frames don't even re-screenshot Chromium!
  await page.evaluate(() => window.renderAt(-1));
  const emptyPng = await page.screenshot({ omitBackground: true });

  const writeFrame = (buf) => new Promise((resolve, reject) => {
    if (ff.stdin.write(buf)) return resolve();
    ff.stdin.once("drain", resolve);
    ff.stdin.once("error", reject);
  });

  let rendered = 0;
  for (let i = 0; i < totalFrames; i++) {
    const t = i / fps;
    const on = await page.evaluate((ts) => window.renderAt(ts), t);
    const png = on ? await page.screenshot({ omitBackground: true }) : emptyPng;
    if (on) rendered++;
    await writeFrame(png);
  }
  ff.stdin.end();
  await browser.close();

  const exitCode = await new Promise((resolve) => ff.on("close", resolve));
  if (exitCode !== 0) {
    throw new Error(`ffmpeg exited with code ${exitCode}`);
  }

  const wins = activeWindows(spec.beats);
  const winPath = args.windows || `${args.out.replace(/\.[^.]+$/, "")}.windows.json`;
  fs.writeFileSync(winPath, `${JSON.stringify(wins, null, 2)}\n`);
  console.log(`rendered ${args.out}: ${totalFrames} frames (${rendered} active) at ${fps} fps -> windows ${winPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
