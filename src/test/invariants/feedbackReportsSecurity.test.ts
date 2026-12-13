import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const MIGRATIONS = path.resolve(__dirname, '../../../supabase/migrations');

const readMigration = (file: string): string =>
  readFileSync(path.join(MIGRATIONS, file), 'utf8');

const createSql = readMigration(
  '20260826160000_add_ui_preferences_and_feedback.sql',
);
const passwordGuardSql = readMigration(
  '20261112100000_guard_remaining_password_session_paths.sql',
);

describe('feedback report database boundaries', () => {
  it('enables RLS on the reports table', () => {
    expect(createSql).toContain(
      'ALTER TABLE public.feedback_reports ENABLE ROW LEVEL SECURITY',
    );
  });

  it('keeps feedback append-only for authenticated clients', () => {
    expect(createSql).toContain(
      'GRANT INSERT ON TABLE public.feedback_reports TO authenticated',
    );
    expect(createSql).not.toContain(
      'GRANT SELECT ON TABLE public.feedback_reports TO authenticated',
    );
    expect(createSql).not.toContain(
      'ON public.feedback_reports FOR SELECT\n  TO authenticated',
    );
  });

  it('binds the live insert policy to the owner and a passwordless session', () => {
    const start = passwordGuardSql.indexOf(
      'ALTER POLICY "Users can submit their own feedback"',
    );
    const statement = passwordGuardSql.slice(
      start,
      passwordGuardSql.indexOf(';', start),
    );

    expect(start).toBeGreaterThan(-1);
    expect(statement).toContain('private.is_passwordless_session()');
    expect(statement).toContain('(SELECT auth.uid()) = user_id');
  });
});
