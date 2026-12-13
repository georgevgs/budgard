import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '../../..');
const SRC = path.join(ROOT, 'src');
const STYLESHEET = path.join(SRC, 'index.css');

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      return sources(full);
    } else if (/\.tsx$/.test(entry.name)) {
      return [full];
    } else {
      return [];
    }
  });

describe('the bento grid', () => {
  it('has no half-width tiles left to span', () => {
    const offenders = sources(SRC)
      .filter((file) =>
        /\bbento-wide\b|\bisWide\b/.test(readFileSync(file, 'utf8')),
      )
      .map((file) => path.relative(ROOT, file));

    expect(
      offenders,
      'every tile is full width, there is no span to ask for',
    ).toEqual([]);
  });

  it('lays the grid out as one column', () => {
    const stylesheet = readFileSync(STYLESHEET, 'utf8');

    expect(stylesheet).not.toContain('.bento-wide');
    expect(stylesheet).not.toMatch(/\.bento\s*\{[^}]*repeat\(2/u);
  });
});
