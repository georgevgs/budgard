import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '../../..');
const MIGRATION =
  'supabase/migrations/20261206100000_harden_owner_triggers.sql';

const GUARDED_TABLES = [
  'categories',
  'category_budgets',
  'expense_tags',
  'recurring_expenses',
  'push_subscriptions',
  'feedback_reports',
];

const readMigration = (): string =>
  readFileSync(path.join(ROOT, MIGRATION), 'utf8').replace(/\s+/g, ' ');

describe('owner trigger guard migration', () => {
  it('fires the owner guard first on every table whose triggers read another account', () => {
    const sql = readMigration();

    GUARDED_TABLES.forEach((table) => {
      expect(sql).toContain(
        `CREATE TRIGGER a0_refuse_foreign_owner BEFORE INSERT OR UPDATE ON public.${table}`,
      );
    });
  });

  it('counts a retyped category against the free cap', () => {
    const sql = readMigration();

    expect(sql).toContain(
      'BEFORE INSERT OR UPDATE OF type ON public.categories',
    );
    expect(sql).toContain(
      "IF TG_OP = 'UPDATE' AND OLD.type = NEW.type THEN RETURN NEW;",
    );
  });

  it('takes function execution away from the anon key', () => {
    const sql = readMigration();

    expect(sql).toContain('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon');
  });
});
