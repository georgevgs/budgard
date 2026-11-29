import { format, parseISO } from 'date-fns';
import { downloadBlob } from '@/constants/download';
import type { Expense } from '@/types/Expense';
import type { Category } from '@/types/Category';
import type { Tag } from '@/types/Tag';
import type { TranslateFunction } from '@/constants/translate';

type CsvCell = string | number | null | undefined;

export type CsvRow = CsvCell[];

export const buildCsv = (headers: string[], rows: CsvRow[]): string => {
  const lines = [headers.map(escapeCsvField).join(',')];

  for (const row of rows) {
    lines.push(row.map(escapeCsvField).join(','));
  }

  return lines.join('\r\n');
};

export const downloadCsv = (filename: string, csv: string): void => {
  // BOM helps Excel/Numbers detect UTF-8.
  downloadBlob(
    filename,
    new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8;' }),
  );
};

export const buildTransactionsCsv = (
  transactions: Expense[],
  categories: Category[],
  tags: Tag[],
  t: TranslateFunction,
): string => {
  const categoryById = new Map(categories.map((c) => [c.id, c.name]));
  const tagById = new Map(tags.map((tag) => [tag.id, tag.name]));

  const headers = [
    t('annualExport.csv.date'),
    t('annualExport.csv.type'),
    t('annualExport.csv.amount'),
    t('annualExport.csv.category'),
    t('annualExport.csv.description'),
    t('annualExport.csv.tag'),
  ];

  const rows = transactions.map((tx) => {
    return [
      format(parseISO(tx.date), 'yyyy-MM-dd'),
      transactionTypeLabel(tx, t),
      formatCsvAmount(signedAmount(tx)),
      lookupOrEmpty(tx.category_id, categoryById),
      tx.description,
      resolveTransactionTags(tx, tagById),
    ];
  });

  return buildCsv(headers, rows);
};

// Defuse Excel/Numbers/LibreOffice formula evaluation when a cell starts with
// =, +, -, @, tab, or CR. The leading apostrophe is the standard mitigation
// for OWASP CSV Injection. Plain numbers (e.g. negative amounts like -3.50)
// are kept as-is so spreadsheets can still sum the Amount column.
const FORMULA_TRIGGERS = /^[=+\-@\t\r]/;
const PLAIN_NUMBER = /^-?\d+(?:\.\d+)?$/;

const escapeCsvField = (cell: CsvCell): string => {
  if (cell === null || cell === undefined) {
    return '';
  }

  let str = String(cell);
  if (FORMULA_TRIGGERS.test(str) && !PLAIN_NUMBER.test(str)) {
    str = `'${str}`;
  }

  if (
    str.includes(',') ||
    str.includes('"') ||
    str.includes('\n') ||
    str.includes('\r')
  ) {
    return `"${str.replace(/"/g, '""')}"`;
  }

  return str;
};

const transactionType = (tx: Expense): 'income' | 'expense' => {
  if (tx.type === 'income') {
    return 'income';
  }

  return 'expense';
};

const transactionTypeLabel = (tx: Expense, t: TranslateFunction): string => {
  return typeLabel(transactionType(tx), t);
};

const typeLabel = (
  type: 'income' | 'expense',
  t: TranslateFunction,
): string => {
  if (type === 'income') {
    return t('annualExport.csv.income');
  }

  return t('annualExport.csv.expense');
};

const signedAmount = (tx: Expense): number => {
  if (transactionType(tx) === 'income') {
    return tx.amount;
  }

  return -tx.amount;
};

const lookupOrEmpty = (
  id: string | null | undefined,
  byId: Map<string, string>,
): string => {
  if (!id) {
    return '';
  }

  return byId.get(id) ?? '';
};

const resolveTransactionTags = (
  transaction: Expense,
  tagById: Map<string, string>,
): string => {
  const names: string[] = [];
  const primaryName =
    transaction.tag?.name ?? lookupOrEmpty(transaction.tag_id, tagById);
  if (primaryName) {
    names.push(primaryName);
  }
  if (transaction.extra_tags) {
    names.push(...transaction.extra_tags.map((tag) => tag.name));
  }

  return [...new Set(names)].join(' | ');
};

const formatCsvAmount = (amount: number): string => {
  return amount.toFixed(2);
};
