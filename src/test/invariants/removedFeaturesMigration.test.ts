import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const sql = readFileSync(
  path.resolve(
    __dirname,
    '../../../supabase/migrations/20261129100000_drop_removed_features.sql',
  ),
  'utf8',
);

const deadObjectsSql = readFileSync(
  path.resolve(
    __dirname,
    '../../../supabase/migrations/20261129200000_drop_dead_objects.sql',
  ),
  'utf8',
);

const DROPPED_TABLES = [
  'financial_connection_accounts',
  'financial_connections',
  'account_balances',
  'goals',
  'accounts',
  'debts',
  'no_spend_days',
  'user_ui_preferences',
  'household_shares',
];

// The first migration drops foreign keys only. These plain columns went with
// the dead objects migration.
const DROPPED_COLUMNS = [
  'debt_id',
  'goal_id',
  'financial_connection_id',
  'external_transaction_id',
];

// Old PWA bundles still select this column, and a missing column turns a
// write into a PGRST204 error. Drop it once those bundles age out.
const KEPT_COLUMNS = ['linked_account_id'];

describe('removed features migration', () => {
  it.each(DROPPED_TABLES)('drops %s', (table) => {
    expect(sql).toContain(`DROP TABLE IF EXISTS public.${table};`);
  });

  it('never cascades, so an unknown dependent stops the migration', () => {
    expect(sql).not.toMatch(/\bCASCADE\b/);
  });

  it('keeps feedback reports and the receipts and finance tables', () => {
    expect(sql).not.toContain('DROP TABLE IF EXISTS public.feedback_reports');
    expect(sql).not.toContain('DROP TABLE IF EXISTS public.expenses');
    expect(sql).not.toContain('DROP TABLE IF EXISTS public.recurring_expenses');
  });

  it.each(DROPPED_COLUMNS)(
    'drops the plain column %s with the dead objects',
    (column) => {
      expect(deadObjectsSql).toMatch(
        new RegExp(`DROP COLUMN IF EXISTS ${column}\\b`),
      );
    },
  );

  it.each(KEPT_COLUMNS)('keeps the plain column %s', (column) => {
    const dropPattern = new RegExp(`DROP COLUMN[^;]*${column}`);

    expect(sql).not.toMatch(dropPattern);
    expect(deadObjectsSql).not.toMatch(dropPattern);
  });

  it('removes the debt and account branches from the expense policies', () => {
    for (const policy of [
      'Household can create expenses',
      'Household can update expenses',
      'Household can manage recurring expenses',
    ]) {
      const start = sql.indexOf(`ALTER POLICY "${policy}"`);
      const statement = sql.slice(start, sql.indexOf(');\n', start));

      expect(start).toBeGreaterThan(-1);
      expect(statement).toContain('WITH CHECK (');
      expect(statement).toContain('private.can_access_financial_space(');
      expect(statement).not.toContain('public.debts');
      expect(statement).not.toContain('public.accounts');
    }
  });

  it('drops the creator check from expense inserts with the column', () => {
    const start = deadObjectsSql.indexOf(
      'ALTER POLICY "Household can create expenses"',
    );
    const statement = deadObjectsSql.slice(
      start,
      deadObjectsSql.indexOf(');\n', start),
    );

    expect(start).toBeGreaterThan(-1);
    expect(statement).toContain('private.can_access_financial_space(');
    expect(statement).not.toContain('created_by');
    expect(deadObjectsSql).toContain('DROP COLUMN IF EXISTS created_by');
  });

  it('unschedules only jobs that call a dropped function', () => {
    expect(sql).toContain("pg_catalog.to_regclass('cron.job') IS NOT NULL");
    expect(sql).toContain('cron.unschedule(job.jobid)');
    expect(sql).not.toContain('process_all_recurring_expenses');
    expect(sql).not.toContain('send-push-notifications');
  });
});
