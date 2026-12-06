import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '../../..');
const MIGRATION =
  'supabase/migrations/20261206110000_keep_terminal_subscription_status.sql';

const readMigration = (): string =>
  readFileSync(path.join(ROOT, MIGRATION), 'utf8').replace(/\s+/g, ' ');

describe('subscription terminal status', () => {
  it('never moves a final status for the same subscription', () => {
    const sql = readMigration();

    expect(sql).toContain(
      "AND NOT ( current_row.stripe_subscription_id = EXCLUDED.stripe_subscription_id AND current_row.status IN ('canceled', 'incomplete_expired') AND EXCLUDED.status NOT IN ('canceled', 'incomplete_expired') );",
    );
  });

  it('keeps the event time ordering', () => {
    const sql = readMigration();

    expect(sql).toContain(
      'current_row.last_stripe_event_at <= EXCLUDED.last_stripe_event_at',
    );
  });

  it('keeps the function callable by the service role only', () => {
    const sql = readMigration();

    expect(sql).toContain(
      'GRANT EXECUTE ON FUNCTION public.apply_subscription_event TO service_role;',
    );
    expect(sql).toContain(
      'REVOKE EXECUTE ON FUNCTION public.apply_subscription_event FROM authenticated;',
    );
  });
});
