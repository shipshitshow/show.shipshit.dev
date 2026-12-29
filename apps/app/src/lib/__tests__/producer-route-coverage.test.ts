import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { classifyPath } from '../producer-access';

const appRoot = join(import.meta.dir, '../../app');

function filesUnder(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? filesUnder(path) : [path];
  });
}

function pathname(file: string): string {
  const parts = relative(appRoot, file).split('/').slice(0, -1);
  return `/${parts.filter((part) => !part.startsWith('(')).join('/')}`;
}

describe('producer route coverage', () => {
  for (const file of filesUnder(join(appRoot, 'api')).filter((path) =>
    /\/route\.tsx?$/.test(path),
  )) {
    const path = pathname(file);
    if (classifyPath(path) === 'public') continue;
    const source = readFileSync(file, 'utf8');
    if (/^export\s*\{[^}]+\}\s*from\s/m.test(source)) continue;

    test(`${path} guards every exported handler`, () => {
      const handlers = source.match(
        /export\s+async\s+function\s+(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/g,
      );
      expect(handlers?.length).toBeGreaterThan(0);
      expect(source).toContain("from '@/lib/producer-auth'");
      // The personal account's own routes need its guard, not the producers'.
      const guard = path.startsWith('/api/vincent/')
        ? /await requireVincent\(\)/g
        : /await requireProducer\(\)/g;
      expect(source.match(guard)?.length ?? 0).toBeGreaterThanOrEqual(
        handlers?.length ?? 0,
      );
    });
  }

  // A layout does not protect its pages: Next.js can render them without it.
  for (const file of filesUnder(join(appRoot, '(protected)/vincent')).filter(
    (path) => path.endsWith('/page.tsx'),
  )) {
    test(`${pathname(file)} guards itself with the owner check`, () => {
      expect(readFileSync(file, 'utf8')).toContain(
        'await requireVincentPage();',
      );
    });
  }

  for (const group of ['(protected)', '(public)']) {
    for (const file of filesUnder(join(appRoot, group)).filter((path) =>
      path.endsWith('/page.tsx'),
    )) {
      const path = pathname(file);
      test(`${group} ${path} has the intended classification`, () => {
        const producer = group === '(protected)' || path.startsWith('/auth/');
        expect(classifyPath(path)).toBe(producer ? 'producer' : 'public');
      });
    }
  }
});
