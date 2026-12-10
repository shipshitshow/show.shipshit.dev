#!/usr/bin/env node
/**
 * Playwright live DOM & visual craft checker for Ship Sh*t Show motion_kit specs.
 *
 * Samples every beat in headless Chromium without ever loading rendered images into
 * an agent's context, measuring actual rendered bounding boxes, safe zones, asterisk
 * & caption keepouts, mobile font-size floor (>= 28 px on 9:16), WCAG AA contrast,
 * and zero runtime/page errors.
 *
 * Usage:
 *   node check_motion.mjs --spec beats.json [--json report.json] [--fonts-dir dir]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  defaultFontsDir,
  dimsFor,
  findChrome,
  loadPlaywright,
} from './render_motion.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Keepouts aligned with editing/scripts/template.py & editing/scripts/package/safezone.py
const RULES = {
  '16x9': {
    asterisk: [1680, 96, 1824, 240],
    lowerThird: [0, 918, 1920, 1080],
    minFontPx: 22,
    safeBox: [96, 96, 1824, 984],
  },
  '9x16': {
    asterisk: [760, 400, 880, 520],
    captionBand: [48, 1120, 888, 1248],
    minFontPx: 28,
    safeBox: [48, 400, 888, 1248],
  },
  card: {
    minFontPx: 24,
  },
};

function parseRgb(colorStr) {
  if (!colorStr) return null;
  const m = colorStr.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  if (colorStr.startsWith('#')) {
    const hex = colorStr.slice(1);
    if (hex.length === 6) {
      return [
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16),
      ];
    }
  }
  return null;
}

function relLuminance([r, g, b]) {
  const f = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function contrastRatio(fg, bg) {
  const l1 = relLuminance(fg);
  const l2 = relLuminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function intersects(a, b) {
  return a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
}

function inside(a, outer, tol = 2) {
  return (
    a[0] >= outer[0] - tol &&
    a[1] >= outer[1] - tol &&
    a[2] <= outer[2] + tol &&
    a[3] <= outer[3] + tol
  );
}

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--spec') args.spec = argv[++i];
    else if (k === '--json') args.json = argv[++i];
    else if (k === '--fonts-dir') args.fontsDir = argv[++i];
  }
  if (!args.spec) {
    console.error(
      'Usage: node check_motion.mjs --spec beats.json [--json report.json] [--fonts-dir dir]',
    );
    process.exit(2);
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv);
  const spec = JSON.parse(fs.readFileSync(args.spec, 'utf8'));
  const fmt = spec.format || '16x9';
  const dims = dimsFor(fmt);
  spec.width = spec.width || dims.width;
  spec.height = spec.height || dims.height;
  spec.fontsDir = args.fontsDir || spec.fontsDir || defaultFontsDir();
  const rules = RULES[fmt] || RULES['16x9'];
  const bgRgb = [13, 13, 13]; // brand charcoal #0D0D0D

  const errors = [];
  const warnings = [];
  const pageErrors = [];
  let textElementsChecked = 0;
  let contrastPassed = 0;
  let contrastTotal = 0;

  const { chromium } = loadPlaywright();
  const browser = await chromium.launch({
    args: ['--force-color-profile=srgb'],
    executablePath: findChrome(),
    headless: true,
  });
  const ctx = await browser.newContext({
    deviceScaleFactor: 1,
    viewport: { height: spec.height, width: spec.width },
  });
  const page = await ctx.newPage();
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await page.goto(`file://${path.join(__dirname, 'kit.html')}`, {
    waitUntil: 'load',
  });
  await page.evaluate((s) => window.initKit(s), spec);
  await page.evaluate(() => document.fonts.ready);

  for (let bi = 0; bi < (spec.beats || []).length; bi++) {
    const bt = spec.beats[bi];
    const dur = Number(bt.b) - Number(bt.a);
    const sampleTimes = [
      Number(bt.a) + Math.min(0.45, dur * 0.4),
      Number(bt.a) + dur * 0.65,
      Math.max(Number(bt.a) + 0.05, Number(bt.b) - 0.08),
    ];
    const seenIssues = new Set();

    for (const t of sampleTimes) {
      const on = await page.evaluate((ts) => window.renderAt(ts), t);
      if (!on) {
        errors.push(`beats[${bi}] (${bt.kind}) at t=${t.toFixed(2)}s rendered blank`);
        continue;
      }
      const texts = await page.evaluate(() => {
        const out = [];
        for (const node of document.querySelectorAll('svg text')) {
          const rect = node.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) continue;
          const cs = window.getComputedStyle(node);
          const opacity = Number(cs.opacity ?? 1);
          if (opacity < 0.1) continue;
          out.push({
            box: [
              Math.round(rect.left),
              Math.round(rect.top),
              Math.round(rect.right),
              Math.round(rect.bottom),
            ],
            fill: cs.fill,
            fontSize: parseFloat(cs.fontSize) || 0,
            fontWeight: Number(cs.fontWeight) || 400,
            text: (node.textContent || '').trim(),
          });
        }
        return out;
      });

      for (const item of texts) {
        textElementsChecked++;
        const label = `beats[${bi}] (${bt.kind}) "${item.text}"`;
        // 1. Canvas bounds check
        if (!inside(item.box, [0, 0, spec.width, spec.height], 1)) {
          const key = `clip:${bi}:${item.text}`;
          if (!seenIssues.has(key)) {
            seenIssues.add(key);
            errors.push(`${label}: clipped outside canvas [${item.box.join(',')}]`);
          }
        }
        // 2. Format safe zone + keepouts
        if (rules.safeBox && !inside(item.box, rules.safeBox, 4)) {
          const key = `safe:${bi}:${item.text}`;
          if (!seenIssues.has(key)) {
            seenIssues.add(key);
            errors.push(
              `${label}: leaves ${fmt} safe box ${JSON.stringify(rules.safeBox)} (at [${item.box.join(',')}])`,
            );
          }
        }
        if (rules.asterisk && intersects(item.box, rules.asterisk)) {
          const key = `ast:${bi}:${item.text}`;
          if (!seenIssues.has(key)) {
            seenIssues.add(key);
            errors.push(`${label}: overlaps ${fmt} asterisk keepout`);
          }
        }
        if (rules.lowerThird && intersects(item.box, rules.lowerThird)) {
          const key = `lt:${bi}:${item.text}`;
          if (!seenIssues.has(key)) {
            seenIssues.add(key);
            errors.push(`${label}: overlaps 16:9 lower-third band`);
          }
        }
        if (
          fmt === '9x16' &&
          bt.mode === 'cutaway' &&
          rules.captionBand &&
          intersects(item.box, rules.captionBand)
        ) {
          const key = `cap:${bi}:${item.text}`;
          if (!seenIssues.has(key)) {
            seenIssues.add(key);
            errors.push(`${label}: overlaps 9:16 karaoke caption band`);
          }
        }
        // 3. Mobile / format font floor
        if (item.fontSize < rules.minFontPx) {
          const key = `font:${bi}:${item.text}`;
          if (!seenIssues.has(key)) {
            seenIssues.add(key);
            warnings.push(
              `${label}: fontSize ${item.fontSize.toFixed(0)}px below ${fmt} floor (${rules.minFontPx}px)`,
            );
          }
        }
        // 4. WCAG AA contrast against brand dark ground
        const rgb = parseRgb(item.fill);
        if (rgb) {
          contrastTotal++;
          const ratio = contrastRatio(rgb, bgRgb);
          const isLarge = item.fontSize >= 24 && item.fontWeight >= 600;
          const threshold = isLarge ? 3.0 : 4.5;
          if (ratio >= threshold) {
            contrastPassed++;
          } else {
            const key = `wcag:${bi}:${item.text}`;
            if (!seenIssues.has(key)) {
              seenIssues.add(key);
              errors.push(
                `${label}: WCAG AA contrast ${ratio.toFixed(2)}:1 < ${threshold}:1`,
              );
            }
          }
        }
      }
    }
  }

  await browser.close();

  for (const pe of pageErrors) errors.push(`pageerror: ${pe}`);
  const status = errors.length ? 'FAIL' : warnings.length ? 'WARN' : 'PASS';
  const report = {
    beatsChecked: (spec.beats || []).length,
    contrast: `${contrastPassed}/${contrastTotal}`,
    errors,
    format: fmt,
    spec: path.resolve(args.spec),
    status,
    textElementsChecked,
    warnings,
  };

  if (args.json) {
    fs.mkdirSync(path.dirname(path.resolve(args.json)), { recursive: true });
    fs.writeFileSync(args.json, `${JSON.stringify(report, null, 2)}\n`);
  }
  console.log(JSON.stringify(report, null, 2));
  process.exit(errors.length ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
