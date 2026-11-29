import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const MIGRATIONS = path.resolve(__dirname, '../../../supabase/migrations');
const sql = readFileSync(
  path.join(
    MIGRATIONS,
    '20261112110000_hoist_financial_space_policy_check.sql',
  ),
  'utf8',
);
const householdSql = readFileSync(
  path.join(MIGRATIONS, '20260831151127_add_secure_household_spaces.sql'),
  'utf8',
);

const dropSql = readFileSync(
  path.join(MIGRATIONS, '20261129100000_drop_removed_features.sql'),
  'utf8',
);

const functionBody = (source: string, signature: string): string => {
  const start = source.indexOf(signature);

  return source.slice(start, source.indexOf('$$;', start));
};

describe('hoisted financial-space read check', () => {
  it('returns no space at all to a password or anonymous session', () => {
    const body = functionBody(
      dropSql,
      'CREATE OR REPLACE FUNCTION private.accessible_financial_space_ids()',
    );

    expect(body).not.toContain('UNION');
    expect(body).toContain('(SELECT private.is_passwordless_session())');
    expect(body).toContain('(SELECT auth.uid()) IS NOT NULL');
  });

  it('no longer shares a household, the set is the caller only', () => {
    const body = functionBody(
      dropSql,
      'CREATE OR REPLACE FUNCTION private.accessible_financial_space_ids()',
    );

    expect(body).toContain('SELECT (SELECT auth.uid())');
    expect(body).not.toContain('household_shares');
    expect(body).not.toContain('subscription');
    expect(body).toContain("SET search_path = ''");
    expect(dropSql).toContain('DROP TABLE IF EXISTS public.household_shares;');
  });

  it('answers the per-row predicate from the same set, so the two cannot drift', () => {
    const body = functionBody(
      sql,
      'CREATE OR REPLACE FUNCTION private.can_access_financial_space',
    );

    expect(body).toContain(
      'p_owner_id IN (SELECT private.accessible_financial_space_ids())',
    );
    expect(body).not.toContain('household_shares');
    expect(dropSql).not.toContain(
      'CREATE OR REPLACE FUNCTION private.can_access_financial_space',
    );
  });

  it('rewrites every finance read policy the household migration created', () => {
    const created = [
      ...householdSql.matchAll(/CREATE POLICY "(Household can [^"]+)"/g),
    ]
      .map((match) => match[1])
      .filter(
        (name) =>
          'Household can manage expenses' !== name &&
          'Household can create expenses' !== name,
      );

    expect(created.length).toBeGreaterThan(10);
    for (const name of created) {
      expect(sql).toContain(`'${name}'`);
    }
  });
});
