import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// The push worker's secret lives only in Vault: pg_cron reads it there and
// the function asks the database whether a token matches. A second copy in
// the function's environment is what made rotation a two-step job with a gap
// that refused runs, so this keeps one from creeping back.
const ROOT = path.resolve(__dirname, '../../..');
const read = (relative: string): string =>
  readFileSync(path.join(ROOT, relative), 'utf8');

const worker = read('supabase/functions/send-push-notifications/index.ts');

describe('push cron secret', () => {
  it('is checked against Vault, never an environment copy', () => {
    expect(worker).not.toContain("Deno.env.get('CRON_SECRET')");
    expect(worker).toContain("'push_cron_secret_matches'");
    expect(worker).toContain('if (tokenMatches !== true)');
  });
});
