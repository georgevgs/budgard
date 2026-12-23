import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const sql = readFileSync(
  path.resolve(
    __dirname,
    '../../../supabase/migrations/20261112100000_guard_remaining_password_session_paths.sql',
  ),
  'utf8',
);

describe('password sessions on the paths outside the finance predicate', () => {
  it('keeps the receipts bucket private and image-only', () => {
    expect(sql).toMatch(/ON CONFLICT \(id\) DO UPDATE\s+SET public = false/);
    expect(sql).toContain(
      "ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']",
    );
  });
});
