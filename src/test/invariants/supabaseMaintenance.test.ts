import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '../../..');
const CONFIG = readFileSync(path.join(ROOT, 'supabase/config.toml'), 'utf8');
const CHECKOUT_MIGRATION = readFileSync(
  path.join(
    ROOT,
    'supabase/migrations/20261121100000_canonical_receipt_folders.sql',
  ),
  'utf8',
);
const FUNCTION_HARDENING_MIGRATION = readFileSync(
  path.join(
    ROOT,
    'supabase/migrations/20260904170059_harden_advisor_functions.sql',
  ),
  'utf8',
);

const PINNED_CLI_MAJOR = Number(
  (
    JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as {
      devDependencies: Record<string, string>;
    }
  ).devDependencies.supabase.split('.')[0],
);

describe('Supabase maintenance configuration', () => {
  // The local email section's name depends on the CLI reading it, and the two
  // have broken each other both ways. On 4 Sep a rename to [local_smtp] made
  // every command fail under a CLI that predated the key; CLI v3 refuses
  // [inbucket] outright. So the section and the repo's pinned CLI major are
  // asserted together: bump one without the other and this fails. Run the CLI
  // through `npx supabase` — a global install on another version is exactly
  // the drift this cannot see.
  it("matches production Postgres and the pinned CLI's local email section", () => {
    expect(CONFIG).toContain('major_version = 17');
    expect(PINNED_CLI_MAJOR).toBe(3);
    expect(CONFIG).toContain('[local_smtp]');
    expect(CONFIG).not.toContain('[inbucket]');
  });

  it('serializes checkout limits with an explicitly typed window', () => {
    expect(CHECKOUT_MIGRATION).toContain(
      "v_window CONSTANT INTERVAL := INTERVAL '10 minutes'",
    );
    expect(CHECKOUT_MIGRATION).toContain('pg_catalog.pg_advisory_xact_lock');
    expect(CHECKOUT_MIGRATION).toContain("SET search_path = ''");
  });

  it('reads the newest definition of the checkout counter', () => {
    const migrations = path.join(ROOT, 'supabase/migrations');
    const definitions = readdirSync(migrations)
      .filter((file) => file.endsWith('.sql'))
      .filter((file) =>
        readFileSync(path.join(migrations, file), 'utf8').includes(
          'CREATE OR REPLACE FUNCTION public.consume_checkout_attempt()',
        ),
      );
    const newest = [...definitions].sort().pop();

    expect(newest).toBe('20261121100000_canonical_receipt_folders.sql');
  });

  it('hardens legacy database functions without changing their signatures', () => {
    expect(FUNCTION_HARDENING_MIGRATION).toContain(
      "ALTER FUNCTION public.tags(public.expenses) SET search_path = ''",
    );
    expect(FUNCTION_HARDENING_MIGRATION).toContain(
      'p_user_id IS NOT NULL AND p_user_id <> v_caller_id',
    );
    expect(FUNCTION_HARDENING_MIGRATION).toContain("SET search_path = ''");
    expect(FUNCTION_HARDENING_MIGRATION).toContain(
      'FROM public.recurring_expenses re',
    );
  });
});
