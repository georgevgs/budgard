import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

import { format } from 'date-fns';
import { el } from 'date-fns/locale';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '../../..');
const SOURCE_FOLDER = path.join(ROOT, 'src');
const DAY_THEN_STANDALONE_MONTH = /['"`][^'"`]*\bdo? L{3,4}\b/;

const sourceFiles = readdirSync(SOURCE_FOLDER, {
  recursive: true,
  encoding: 'utf8',
}).filter((file) => /\.tsx?$/.test(file) && false === /\.test\./.test(file));

// date-fns has two forms of a month. `LLLL` stands alone, `MMMM` follows a
// day. English spells both the same, so only Greek shows the mistake.
describe('date formats', () => {
  it('writes the month after a day in the genitive', () => {
    const date = new Date(2026, 11, 23);

    expect(format(date, 'd MMMM', { locale: el })).toBe('23 Δεκεμβρίου');
  });

  it('never puts a standalone month after a day', () => {
    const offenders = sourceFiles.filter((file) =>
      DAY_THEN_STANDALONE_MONTH.test(
        readFileSync(path.join(SOURCE_FOLDER, file), 'utf8'),
      ),
    );

    expect(offenders, 'use MMMM or MMM after a day number').toEqual([]);
  });
});
