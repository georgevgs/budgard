import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const MIGRATIONS = path.resolve(__dirname, '../../../supabase/migrations');

const readMigration = (file: string): string =>
  readFileSync(path.join(MIGRATIONS, file), 'utf8');

// The read and delete policies still come from the first migration, the insert
// and update policies were re-created by the canonical folders migration.
const sharedReceiptsSql = readMigration(
  '20260904113851_share_household_receipts.sql',
);
const canonicalFoldersSql = readMigration(
  '20261121100000_canonical_receipt_folders.sql',
);
const legacyDropSql = readMigration(
  '20260925140000_drop_legacy_receipt_policies.sql',
);

const LIVE_POLICIES = [
  {
    name: 'Household can read receipts',
    sql: sharedReceiptsSql,
    operation: 'FOR SELECT',
    guardedBlocks: 1,
  },
  {
    name: 'Household can insert receipts',
    sql: canonicalFoldersSql,
    operation: 'FOR INSERT',
    guardedBlocks: 2,
  },
  {
    name: 'Household can update receipts',
    sql: canonicalFoldersSql,
    operation: 'FOR UPDATE',
    guardedBlocks: 3,
  },
  {
    name: 'Household can delete receipts',
    sql: sharedReceiptsSql,
    operation: 'FOR DELETE',
    guardedBlocks: 1,
  },
];

const statementFrom = (sql: string, policy: string): string => {
  const start = sql.indexOf(`CREATE POLICY "${policy}"`);

  return sql.slice(start, sql.indexOf(';', start));
};

describe('receipt Storage boundary', () => {
  it.each(LIVE_POLICIES)(
    '$name uses the shared financial-space predicate',
    ({ name, sql, operation }) => {
      const statement = statementFrom(sql, name);

      expect(statement).toContain(operation);
      expect(statement).toContain('private.can_access_financial_space(');
    },
  );

  it('checks both sides of an update so objects cannot move across spaces', () => {
    const statement = statementFrom(
      canonicalFoldersSql,
      'Household can update receipts',
    );
    const withCheck = statement.slice(statement.indexOf('WITH CHECK ('));

    expect(statement).toContain('USING (');
    expect(withCheck).toContain('private.can_access_financial_space(');
  });

  it.each(LIVE_POLICIES)(
    '$name rejects malformed owner folders before the UUID cast',
    ({ name, sql, guardedBlocks }) => {
      const statement = statementFrom(sql, name);

      expect(statement.split('CASE').length - 1).toBe(guardedBlocks);
      expect(statement.split('ELSE NULL').length - 1).toBe(guardedBlocks);
      expect(statement).toMatch(/\[0-9a-f\]\{8\}.*\[0-9a-f\]\{12\}/);
    },
  );

  // Permissive policies OR together: one dashboard-made policy that checks
  // only the folder owner re-opens everything the shared predicate closes.
  it('drops the dashboard policies that sat beside the shared predicate', () => {
    expect(legacyDropSql).toContain(
      'DROP POLICY IF EXISTS "Users can view own receipts" ON storage.objects;',
    );
    expect(legacyDropSql).toContain(
      'DROP POLICY IF EXISTS "Users can upload receipts to own folder" ON storage.objects;',
    );
    expect(legacyDropSql).toContain("NOT LIKE '%can_access_financial_space%'");
    expect(legacyDropSql).toContain('RAISE EXCEPTION');
  });
});
