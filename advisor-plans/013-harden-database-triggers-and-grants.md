# Plan 013: Database triggers answer only for the caller, the category cap holds on retype, and CI sweeps grants

> **Executor instructions**: Follow this plan step by step. Run every verification command and confirm the expected
> result before the next step. If a STOP condition occurs, stop and report, do not improvise. Never commit, amend,
> push, stash or reset, leave every change uncommitted. Code style follows `~/.agents/AGENTS.md`. When done, update
> this plan's row in `advisor-plans/README.md`, unless a reviewer dispatched you and said they keep the index.
>
> **Drift check (run first)**: `git diff --stat a7c0d91 -- supabase/migrations supabase/tests/security_boundaries.sql docs/architecture.md src/test/invariants`
> New files in `supabase/migrations/` dated after `20261129200000` are a STOP condition (re-check numbering and
> overlap first).

## Status

- **Priority**: P1
- **Effort**: M
- **Risk**: MED (migration cannot be run locally, CI runs it)
- **Depends on**: none
- **Category**: security
- **Planned at**: commit `a7c0d91`, 2026-12-06

## Why this matters

Three gaps in the database layer:

1. **Paywall bypass.** The free tier allows 10 categories per type, but the trigger fires on `INSERT` only. A free
   user creates 10 expense categories, retypes them to income, creates 10 more and retypes back. The recurring cap
   already guards `UPDATE OF type`; categories do not.
2. **Cross-account probing.** Postgres runs BEFORE ROW triggers before the row-level security `WITH CHECK`. The
   free-cap and Pro-only triggers run with definer rights and read data for whatever `user_id` the client sends. A
   signed-in user who inserts a row naming another account's UUID gets "requires a Pro subscription" or a policy
   error depending on that account's plan, and can take its advisory locks.
3. **No grant guard.** Nothing stops the next function added to `public` from being executable with the anon key.
   Supabase grants new functions to `anon` by default, and that has slipped once already
   (`20260825084054_restrict_trigger_function_execution.sql` had to clean up). The SQL suite never checks catalog
   invariants, so such a slip passes CI.

## Current state

- **Docker is not available on this machine.** The SQL suite `supabase/tests/security_boundaries.sql` and the
  migrations only run in CI (`.github/workflows/ci.yml`, job that runs `bunx supabase start` then `psql ... -v
  ON_ERROR_STOP=1 -f supabase/tests/security_boundaries.sql`). Locally you verify with the Vitest text invariant in
  Step 4 and careful reading. Write the SQL exactly as given.
- Latest migration: `supabase/migrations/20261129200000_drop_dead_objects.sql`. New file name:
  `supabase/migrations/20261206100000_harden_owner_triggers.sql`.
- `supabase/migrations/20260727000002_enforce_free_category_cap.sql` (still the latest definition):
  `public.enforce_free_category_cap()` is `SECURITY DEFINER SET search_path = public`, reads `subscriptions` for
  `NEW.user_id` (status in trialing/active/past_due means Pro), counts `categories` of `NEW.type` excluding `NEW.id`,
  raises `check_violation` 'Free plan allows up to 10 categories' at 10. Trigger:
  `CREATE TRIGGER categories_free_cap BEFORE INSERT ON public.categories FOR EACH ROW EXECUTE FUNCTION public.enforce_free_category_cap();`
- Definer BEFORE triggers that read `NEW.user_id` (latest definitions):
  - `public.enforce_pro_only_insert()` on `category_budgets` (trigger `category_budgets_pro_only`) and `expense_tags`
    (`expense_tags_pro_only`), from `20260727000000` and `20260727000003`.
  - `public.enforce_free_category_cap()` on `categories` (`categories_free_cap`).
  - `public.enforce_free_recurring_expense_cap()` on `recurring_expenses` (`recurring_expenses_free_cap`, INSERT OR
    UPDATE OF type).
  - `private.enforce_push_subscription_limit()` on `push_subscriptions` (`enforce_push_subscription_limit`).
  - `private.limit_feedback_reports()` on `feedback_reports` (`feedback_reports_limit`).
- Postgres fires same-event triggers in name order, so a trigger named `a0_...` fires before all of the above.
- Service role (Edge Functions), pg_cron and Auth run without a `sub` claim, so `auth.uid()` is NULL for them.
- `supabase/tests/security_boundaries.sql` (470 lines): one transaction, fixtures `security_test_users(owner_id,
  other_id)`, `pg_temp.sign_in(user_id, 'otp')` sets the JWT claims, then `SET LOCAL ROLE authenticated;` and a
  `DO $$ ... $$;` block per area that `RAISE EXCEPTION`s on failure. Expected errors are caught with
  `EXCEPTION WHEN insufficient_privilege THEN NULL;` or `WHEN check_violation`. The block titled "Household sharing is
  gone" (starts ~line 210) ends before the comment "Per-account ceilings on client-writable stores" (~line 280).
  The file ends with `ROLLBACK;`.
- Fixture categories use `(user_id, name, type, color, icon)` with `'expense', 'primary', 'Tag'`.
- `category_budgets` columns: `user_id`, `category_id` (FK, checked at statement end, after BEFORE triggers),
  `monthly_amount NUMERIC NOT NULL CHECK (> 0)`.
- `docs/architecture.md:530-532`:

```
Security-definer functions use an empty `search_path` with schema-qualified
objects. Compatibility parameters in legacy RPCs must be validated rather
than silently ignored.
```

  That is not true of older functions (`enforce_pro_only_insert`, `enforce_free_recurring_expense_cap`,
  `process_all_recurring_expenses` and others still use `search_path = public`).
- Text invariants live in `src/test/invariants/`; `recurringTriggerPermissions.test.ts` reads a migration with
  `readFileSync`, collapses whitespace and asserts `toContain`. Copy it.

## Commands you will need

| Purpose | Command | Expected on success |
| --- | --- | --- |
| Install (worktree only) | `bun install --frozen-lockfile` | exit 0 |
| New invariant | `bunx vitest run src/test/invariants/ownerTriggerGuard.test.ts` | pass |
| All tests | `npm run test` | all pass |
| Lint / house style | `npm run lint` and `~/.agents/house-style/bin/house-lint` | clean |

## Scope

**In scope**:
- `supabase/migrations/20261206100000_harden_owner_triggers.sql` (create)
- `supabase/tests/security_boundaries.sql`
- `src/test/invariants/ownerTriggerGuard.test.ts` (create)
- `docs/architecture.md` (the one paragraph above). Do not run prettier on `.md` files.

**Out of scope**: editing any existing migration (append-only history), Edge Functions, app code, `supabase/config.toml`,
rewriting other functions' `search_path`.

## Steps

### Step 1: Confirm the assumptions before writing SQL

Run and read:
- `grep -n "user_id" supabase/migrations/*expense_tags*.sql supabase/migrations/*push_subscriptions*.sql | head` and
  confirm every table in the trigger list has a `user_id` column.
- `grep -rn "CREATE TRIGGER a" supabase/migrations/` must print nothing (no existing trigger name sorts before `a0_`).
- `grep -rln "enforce_free_category_cap" supabase/migrations/` prints only `20260727000002...` and
  `20260825084054...`.

Any surprise is a STOP condition.

### Step 2: Write the migration

Create `supabase/migrations/20261206100000_harden_owner_triggers.sql` with exactly this content:

```sql
-- BEFORE triggers run before the row level security check, and the free-tier
-- and Pro triggers read data for whatever user_id the row names. A row naming
-- another account could learn that account's plan before the policy refused
-- it. This guard fires first on those tables and refuses such a row. Service
-- role, pg_cron and Auth run without auth.uid() and pass.
CREATE OR REPLACE FUNCTION private.refuse_foreign_owner()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NEW.user_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Row names another account'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.refuse_foreign_owner()
  FROM PUBLIC, anon, authenticated, service_role;

-- Triggers fire in name order, a0_ sorts before every existing trigger here.
CREATE TRIGGER a0_refuse_foreign_owner
  BEFORE INSERT OR UPDATE ON public.categories
  FOR EACH ROW EXECUTE FUNCTION private.refuse_foreign_owner();

CREATE TRIGGER a0_refuse_foreign_owner
  BEFORE INSERT OR UPDATE ON public.category_budgets
  FOR EACH ROW EXECUTE FUNCTION private.refuse_foreign_owner();

CREATE TRIGGER a0_refuse_foreign_owner
  BEFORE INSERT OR UPDATE ON public.expense_tags
  FOR EACH ROW EXECUTE FUNCTION private.refuse_foreign_owner();

CREATE TRIGGER a0_refuse_foreign_owner
  BEFORE INSERT OR UPDATE ON public.recurring_expenses
  FOR EACH ROW EXECUTE FUNCTION private.refuse_foreign_owner();

CREATE TRIGGER a0_refuse_foreign_owner
  BEFORE INSERT OR UPDATE ON public.push_subscriptions
  FOR EACH ROW EXECUTE FUNCTION private.refuse_foreign_owner();

CREATE TRIGGER a0_refuse_foreign_owner
  BEFORE INSERT OR UPDATE ON public.feedback_reports
  FOR EACH ROW EXECUTE FUNCTION private.refuse_foreign_owner();

-- The category cap counted inserts only, so retyping a category moved it
-- past the free limit. Retyping now counts like an insert, as the recurring
-- cap already does.
CREATE OR REPLACE FUNCTION public.enforce_free_category_cap()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  is_pro BOOLEAN;
  type_count INTEGER;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.type = NEW.type THEN
    RETURN NEW;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.subscriptions
    WHERE user_id = NEW.user_id
      AND status IN ('trialing', 'active', 'past_due')
  ) INTO is_pro;

  IF is_pro THEN
    RETURN NEW;
  END IF;

  SELECT count(*) INTO type_count
  FROM public.categories
  WHERE user_id = NEW.user_id
    AND type = NEW.type
    AND id <> NEW.id;

  IF type_count >= 10 THEN
    RAISE EXCEPTION 'Free plan allows up to 10 categories'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_free_category_cap()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS categories_free_cap ON public.categories;

CREATE TRIGGER categories_free_cap
  BEFORE INSERT OR UPDATE OF type ON public.categories
  FOR EACH ROW EXECUTE FUNCTION public.enforce_free_category_cap();

-- The anon key calls no function. Revoke it from every function of ours in
-- public, keeping the grants signed-in users and the service role already
-- have. The SQL security suite fails when a new function is left open.
DO $$
DECLARE
  routine RECORD;
BEGIN
  FOR routine IN
    SELECT p.oid::regprocedure AS signature
    FROM pg_catalog.pg_proc AS p
    JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prokind = 'f'
      AND NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_depend AS d
        WHERE d.classid = 'pg_catalog.pg_proc'::regclass
          AND d.objid = p.oid
          AND d.deptype = 'e'
      )
  LOOP
    IF has_function_privilege('authenticated', routine.signature, 'EXECUTE') THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', routine.signature);
    END IF;
    IF has_function_privilege('service_role', routine.signature, 'EXECUTE') THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', routine.signature);
    END IF;
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon', routine.signature);
  END LOOP;
END;
$$;
```

**Verify**: `grep -c "CREATE TRIGGER a0_refuse_foreign_owner" supabase/migrations/20261206100000_harden_owner_triggers.sql` → `6`.

### Step 3: Extend the SQL security suite

In `supabase/tests/security_boundaries.sql`, insert two blocks directly after the `$$;` that closes the "Household
sharing is gone" block and before the "Per-account ceilings" comment, and one catalog block directly before the final
`ROLLBACK;`.

Block A, cross-account trigger guard (the other account is signed in at this point; re-state it anyway):

```sql
-- A row naming another account is refused before any trigger reads that
-- account's plan, so the answer is the same whatever plan it is on.
RESET ROLE;
SELECT pg_temp.sign_in(other_id, 'otp') FROM security_test_users;
SET LOCAL ROLE authenticated;

DO $$
DECLARE
  owner_uuid UUID;
BEGIN
  SELECT owner_id INTO owner_uuid FROM security_test_users;

  BEGIN
    INSERT INTO public.category_budgets (user_id, category_id, monthly_amount)
    VALUES (owner_uuid, gen_random_uuid(), 10);
    RAISE EXCEPTION 'A row naming another account was stored';
  EXCEPTION
    WHEN insufficient_privilege THEN NULL;
    WHEN check_violation THEN
      RAISE EXCEPTION 'A trigger answered for another account before the owner guard';
  END;
END;
$$;
```

Block B, category cap on retype (the owner is free at this point in the file):

```sql
-- Retyping a category counts against the free cap like an insert.
RESET ROLE;
SELECT pg_temp.sign_in(owner_id, 'otp') FROM security_test_users;
SET LOCAL ROLE authenticated;

DO $$
DECLARE
  owner_uuid UUID;
  expense_count INTEGER;
  income_category UUID;
BEGIN
  SELECT owner_id INTO owner_uuid FROM security_test_users;
  SELECT count(*) INTO expense_count
  FROM public.categories WHERE user_id = owner_uuid AND type = 'expense';

  INSERT INTO public.categories (user_id, name, type, color, icon)
  SELECT owner_uuid, 'Cap fixture ' || n, 'expense', 'primary', 'Tag'
  FROM generate_series(1, 10 - expense_count) AS n;

  INSERT INTO public.categories (user_id, name, type, color, icon)
  VALUES (owner_uuid, 'Cap fixture income', 'income', 'primary', 'Tag')
  RETURNING id INTO income_category;

  UPDATE public.categories SET name = 'Cap fixture renamed'
  WHERE user_id = owner_uuid AND name = 'Security fixture owner';

  BEGIN
    UPDATE public.categories SET type = 'expense' WHERE id = income_category;
    RAISE EXCEPTION 'Retyping a category passed the free category cap';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
END;
$$;
```

If `expense_count` could exceed 10 the `generate_series` inserts nothing, which is fine.

Block C, catalog sweep, run as the administrator, placed directly before `ROLLBACK;`:

```sql
-- Catalog invariants: every public table has row level security, and the
-- anon key can execute no function of ours in public.
RESET ROLE;

DO $$
DECLARE
  unprotected TEXT;
  anon_callable TEXT;
BEGIN
  SELECT string_agg(c.relname, ', ') INTO unprotected
  FROM pg_catalog.pg_class AS c
  JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relkind IN ('r', 'p')
    AND NOT c.relrowsecurity;

  IF unprotected IS NOT NULL THEN
    RAISE EXCEPTION 'Public tables without row level security: %', unprotected;
  END IF;

  SELECT string_agg(p.oid::regprocedure::text, ', ') INTO anon_callable
  FROM pg_catalog.pg_proc AS p
  JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.prokind = 'f'
    AND NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_depend AS d
      WHERE d.classid = 'pg_catalog.pg_proc'::regclass
        AND d.objid = p.oid
        AND d.deptype = 'e'
    )
    AND has_function_privilege('anon', p.oid, 'EXECUTE');

  IF anon_callable IS NOT NULL THEN
    RAISE EXCEPTION 'Functions the anon key can execute: %', anon_callable;
  END IF;
END;
$$;
```

**Verify**: `grep -c "RAISE EXCEPTION" supabase/tests/security_boundaries.sql` is 5 higher than before your edit
(`git diff --stat` shows only additions in this file).

### Step 4: A local text invariant

Create `src/test/invariants/ownerTriggerGuard.test.ts` modelled on `recurringTriggerPermissions.test.ts`. Assert, on
the whitespace-collapsed migration text:
- each of the six `CREATE TRIGGER a0_refuse_foreign_owner BEFORE INSERT OR UPDATE ON public.<table>` lines is present
  (one `it` with a table list),
- `BEFORE INSERT OR UPDATE OF type ON public.categories` is present,
- `IF TG_OP = 'UPDATE' AND OLD.type = NEW.type THEN RETURN NEW;` is present,
- `REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon` is present.

Write the test with plain string arrays and `for` loops or `forEach`, matching the sibling file. Break one migration
line, watch the test fail, restore it.

**Verify**: `bunx vitest run src/test/invariants/ownerTriggerGuard.test.ts` → pass.

### Step 5: Correct the architecture doc

Replace the paragraph at `docs/architecture.md:530-532` with:

```
New security-definer functions use an empty `search_path` with
schema-qualified objects; some older ones still pin `search_path = public`.
A new function in `public` revokes EXECUTE from PUBLIC and anon, and the SQL
security suite fails if one is left callable with the anon key.
Compatibility parameters in legacy RPCs must be validated rather than
silently ignored.
```

**Verify**: `npm run test` → all pass (the agent-docs parity test is unaffected, `CLAUDE.md` is untouched).

## Done criteria

- [ ] Migration, SQL blocks and doc paragraph exactly as specified
- [ ] `npm run test`, `npm run lint` exit 0; `~/.agents/house-style/bin/house-lint` clean
- [ ] `git status --short` shows only in-scope paths, nothing committed
- [ ] Report states plainly that the migration and SQL suite were **not** run locally (no Docker) and will run in CI

## STOP conditions

- Step 1 finds a table without `user_id`, an existing trigger whose name sorts before `a0_`, or a later redefinition of
  `enforce_free_category_cap`.
- You feel a need to edit an existing migration.
- A house-lint finding looks wrong. Name the rule and stop.

## Maintenance notes

- After review the owner applies the migration (`supabase db push`) and watches the CI "Security boundaries" step. If
  the catalog sweep fails, its message names the exact function or table, that is the next fix.
- Any app flow that legitimately writes a row for another user (none today, household sharing was removed) would now
  get 42501; that is intended.
- The owner guard leaves `search_path = public` on the older definer functions; rewriting them is hygiene, not
  exploitable through PostgREST, and was left out to keep this migration small.
