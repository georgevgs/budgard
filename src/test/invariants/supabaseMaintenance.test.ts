import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '../../..');
const CONFIG = readFileSync(path.join(ROOT, 'supabase/config.toml'), 'utf8');

const PINNED_CLI_MAJOR = Number(
  (
    JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as {
      devDependencies: Record<string, string>;
    }
  ).devDependencies.supabase.split('.')[0],
);

describe('Supabase maintenance configuration', () => {
  // The local email section's name depends on the CLI reading it, and the two
  // have broken each other both ways. A [local_smtp] section fails under a CLI
  // that predates the key, and CLI v3 refuses [inbucket] outright. So the section and the repo's pinned CLI major are
  // asserted together: bump one without the other and this fails. Run the CLI
  // through `npx supabase` — a global install on another version is exactly
  // the drift this cannot see.
  it("matches production Postgres and the pinned CLI's local email section", () => {
    expect(CONFIG).toContain('major_version = 17');
    expect(PINNED_CLI_MAJOR).toBe(3);
    expect(CONFIG).toContain('[local_smtp]');
    expect(CONFIG).not.toContain('[inbucket]');
  });
});
