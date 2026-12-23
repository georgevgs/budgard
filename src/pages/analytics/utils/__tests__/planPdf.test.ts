import { describe, expect, it } from 'vitest';
import type { TranslateFunction } from '@/constants/translate';
import type { PlanReport } from '@/constants/planReport';
import { buildPdf } from '@/pages/analytics/utils/pdfDocument';
import { paginate, tableLines } from '@/pages/analytics/utils/planPdf';

// jsdom has no Blob.arrayBuffer. Latin 1 keeps one character per byte.
const readText = (blob: Blob): Promise<string> =>
  new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.readAsText(blob, 'latin1');
  });

const translate = (key: string) => key;

describe('buildPdf', () => {
  it('points every offset at its own object, so strict readers open it', async () => {
    const page = {
      jpeg: new Uint8Array([255, 216, 255, 217]),
      width: 2,
      height: 3,
    };
    const text = await readText(buildPdf([page, page]));
    const start = Number(text.split('startxref\n')[1].split('\n')[0]);
    const offsets = [...text.slice(start).matchAll(/(\d{10}) 00000 n /g)];

    expect(text.slice(start, start + 4)).toBe('xref');
    expect(offsets).toHaveLength(8);
    offsets.forEach((match, index) => {
      expect(text.slice(Number(match[1]))).toMatch(
        new RegExp(`^${index + 1} 0 obj`),
      );
    });
  });
});

describe('the table', () => {
  const report: PlanReport = {
    month: '2026-11-01',
    income: 200,
    planned: 150,
    actual: 135,
    toSpend: { planned: 100, actual: 85 },
    limits: [
      {
        id: 'a',
        name: 'Food',
        kind: 'flexible',
        planned: 60,
        actual: 80,
        balance: -20,
      },
    ],
    rows: [
      {
        id: 'b',
        name: 'Car',
        kind: 'reserve',
        planned: 50,
        actual: 50,
        balance: 90,
      },
    ],
  };

  it('prints the report as it is, with a balance only for savings', () => {
    const lines = tableLines({
      report,
      title: '',
      format: (minor) => minor.toString(),
      t: translate as TranslateFunction,
    });

    expect(lines.map((line) => line.cells.slice(1))).toEqual([
      ['50', '50', '90'],
      ['100', '85', ''],
      ['60', '80', ''],
      ['150', '135', ''],
    ]);
  });

  it('keeps every line when a plan needs a second page', () => {
    expect(paginate([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });
});
