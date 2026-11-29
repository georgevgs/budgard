-- The app no longer has debts, net worth accounts, goals, no-spend days, the
-- Today layout preference, household sharing or bank connections. This drops
-- their tables, functions and triggers.
--
-- This deletes data. The tables are not archived, restore from a backup to
-- bring any of it back.
--
-- Kept on purpose, so old PWA bundles that still send or select them do not
-- fail with PGRST204: the plain columns expenses.debt_id, expenses.goal_id,
-- expenses.financial_connection_id, expenses.external_transaction_id and
-- recurring_expenses.linked_account_id. Only their foreign keys go. Existing
-- debt_payment rows and the expenses type CHECK stay as they are.
--
-- The tables are dropped without a cascade, so a dependent object this file
-- does not know about stops the migration instead of being removed silently.
-- Every IF EXISTS keeps a fresh replay and production on the same path.

-- ============================================================================
-- 1. The financial space is the caller's own
--
-- Household sharing is gone, so the set of spaces a session may reach is its
-- own id, still empty for password and anonymous sessions. Every finance
-- policy, the receipts bucket and private.can_access_financial_space ask this
-- set, so changing it here is what ends cross-user access.
-- ============================================================================

CREATE OR REPLACE FUNCTION private.accessible_financial_space_ids()
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT (SELECT auth.uid())
  WHERE (SELECT auth.uid()) IS NOT NULL
    AND (SELECT private.is_passwordless_session());
$$;

REVOKE ALL ON FUNCTION private.accessible_financial_space_ids()
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.accessible_financial_space_ids()
  TO authenticated, service_role;

COMMENT ON FUNCTION private.accessible_financial_space_ids() IS
  'The space this session may reach: its own. Empty for password or anonymous sessions.';

-- ============================================================================
-- 2. Policies that read a table about to go
--
-- Dropping a table removes every policy whose expression mentions it, even a
-- policy on another table. Three policies check a reference into the dropped
-- tables. ALTER POLICY keeps their roles and their hoisted USING clauses and
-- only removes the reference branch from WITH CHECK. The rest of each check is
-- as written in 20260831151127_add_secure_household_spaces.sql.
-- ============================================================================

ALTER POLICY "Household can create expenses" ON public.expenses
  WITH CHECK (
    (SELECT private.can_access_financial_space(user_id))
    AND created_by = (SELECT auth.uid())
    AND (category_id IS NULL OR EXISTS (
      SELECT 1 FROM public.categories AS category
      WHERE category.id = category_id AND category.user_id = expenses.user_id
    ))
    AND (tag_id IS NULL OR EXISTS (
      SELECT 1 FROM public.tags AS tag
      WHERE tag.id = tag_id AND tag.user_id = expenses.user_id
    ))
    AND (recurring_expense_id IS NULL OR EXISTS (
      SELECT 1 FROM public.recurring_expenses AS recurring
      WHERE recurring.id = recurring_expense_id AND recurring.user_id = expenses.user_id
    ))
  );

ALTER POLICY "Household can update expenses" ON public.expenses
  WITH CHECK (
    (SELECT private.can_access_financial_space(user_id))
    AND (category_id IS NULL OR EXISTS (
      SELECT 1 FROM public.categories AS category
      WHERE category.id = category_id AND category.user_id = expenses.user_id
    ))
    AND (tag_id IS NULL OR EXISTS (
      SELECT 1 FROM public.tags AS tag
      WHERE tag.id = tag_id AND tag.user_id = expenses.user_id
    ))
    AND (recurring_expense_id IS NULL OR EXISTS (
      SELECT 1 FROM public.recurring_expenses AS recurring
      WHERE recurring.id = recurring_expense_id AND recurring.user_id = expenses.user_id
    ))
  );

ALTER POLICY "Household can manage recurring expenses"
  ON public.recurring_expenses
  WITH CHECK (
    (SELECT private.can_access_financial_space(user_id))
    AND (category_id IS NULL OR EXISTS (
      SELECT 1 FROM public.categories AS category
      WHERE category.id = category_id
        AND category.user_id = recurring_expenses.user_id
    ))
  );

-- ============================================================================
-- 3. Budget alerts count what the budget ring counts
--
-- Same as 20261112130000_count_loan_payments_in_budget_alerts.sql without the
-- loan payment branch and without the goal branch. The ring is
-- src/common/hooks/useMonthlyPosition.ts, and the two must agree:
--   spending is an expense row that is not excluded
--   a set-aside is an excluded expense row in a savings category
-- Category budget alerts are unchanged.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_users_crossed_budget(
  p_today     DATE,
  p_yesterday DATE
)
RETURNS TABLE(
  user_id          UUID,
  monthly_amount   NUMERIC,
  current_total    NUMERIC,
  default_currency TEXT
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RETURN QUERY
  WITH push_users AS (
    SELECT DISTINCT ps.user_id FROM public.push_subscriptions ps
  ),
  totals AS (
    SELECT
      ub.user_id,
      ub.monthly_amount,
      COALESCE(ub.default_currency, 'EUR') AS default_currency,
      COALESCE(SUM(e.amount) FILTER (WHERE e.date <= p_today), 0)::numeric    AS total_today,
      COALESCE(SUM(e.amount) FILTER (WHERE e.date <= p_yesterday), 0)::numeric AS total_yesterday
    FROM push_users pu
    JOIN public.user_budgets ub ON ub.user_id = pu.user_id
    LEFT JOIN public.expenses e
      ON e.user_id = ub.user_id
      AND (
        (e.type = 'expense' AND e.is_excluded = false)
        OR (
          e.type = 'expense'
          AND e.is_excluded = true
          AND EXISTS (
            SELECT 1 FROM public.categories c
            WHERE c.id = e.category_id
              AND c.kind = 'savings'
          )
        )
      )
      AND e.date >= date_trunc('month', p_today)::date
      AND e.date <= p_today
    GROUP BY ub.user_id, ub.monthly_amount, ub.default_currency
  )
  SELECT
    t.user_id,
    t.monthly_amount,
    t.total_today AS current_total,
    t.default_currency
  FROM totals t
  WHERE t.total_today    >= t.monthly_amount
    AND t.total_yesterday <  t.monthly_amount;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_users_crossed_budget(DATE, DATE) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.get_users_crossed_budget(DATE, DATE) TO service_role;

CREATE OR REPLACE FUNCTION public.get_users_approaching_budget(
  p_today     DATE,
  p_yesterday DATE
)
RETURNS TABLE(
  user_id          UUID,
  monthly_amount   NUMERIC,
  current_total    NUMERIC,
  default_currency TEXT
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RETURN QUERY
  WITH push_users AS (
    SELECT DISTINCT ps.user_id FROM public.push_subscriptions ps
  ),
  totals AS (
    SELECT
      ub.user_id,
      ub.monthly_amount,
      COALESCE(ub.default_currency, 'EUR') AS default_currency,
      COALESCE(SUM(e.amount) FILTER (WHERE e.date <= p_today), 0)::numeric    AS total_today,
      COALESCE(SUM(e.amount) FILTER (WHERE e.date <= p_yesterday), 0)::numeric AS total_yesterday
    FROM push_users pu
    JOIN public.user_budgets ub ON ub.user_id = pu.user_id
    LEFT JOIN public.expenses e
      ON e.user_id = ub.user_id
      AND (
        (e.type = 'expense' AND e.is_excluded = false)
        OR (
          e.type = 'expense'
          AND e.is_excluded = true
          AND EXISTS (
            SELECT 1 FROM public.categories c
            WHERE c.id = e.category_id
              AND c.kind = 'savings'
          )
        )
      )
      AND e.date >= date_trunc('month', p_today)::date
      AND e.date <= p_today
    GROUP BY ub.user_id, ub.monthly_amount, ub.default_currency
  )
  SELECT
    t.user_id,
    t.monthly_amount,
    t.total_today AS current_total,
    t.default_currency
  FROM totals t
  WHERE t.total_today    >= 0.8 * t.monthly_amount
    AND t.total_yesterday <  0.8 * t.monthly_amount
    AND t.total_today    <  t.monthly_amount;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_users_approaching_budget(DATE, DATE) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.get_users_approaching_budget(DATE, DATE) TO service_role;

-- ============================================================================
-- 4. Scheduled jobs
--
-- No migration schedules a job for a removed feature, the debt balance was
-- refreshed by the client. A job made by hand in the dashboard that calls one
-- of the functions dropped below would fail every run, so unschedule any.
-- ============================================================================

DO $$
BEGIN
  IF pg_catalog.to_regclass('cron.job') IS NOT NULL THEN
    PERFORM cron.unschedule(job.jobid)
    FROM cron.job AS job
    WHERE job.command ~ (
      'recompute_debt_balance|refresh_debt_balances|get_debt_payments_due_on'
      || '|upsert_account_balance|invest_goal_surplus'
      || '|ingest_connected_transactions'
    );
  END IF;
END;
$$;

-- ============================================================================
-- 5. Triggers
--
-- Triggers on expenses go first, they call functions dropped in the next step.
-- Triggers on the dropped tables are named too, so the function drops are not
-- blocked by them.
-- ============================================================================

DROP TRIGGER IF EXISTS expenses_sync_debt ON public.expenses;
DROP TRIGGER IF EXISTS expenses_sync_linked_investment ON public.expenses;
DROP TRIGGER IF EXISTS expenses_validate_goal_space ON public.expenses;
DROP TRIGGER IF EXISTS expenses_validate_connection_space ON public.expenses;
DROP TRIGGER IF EXISTS expenses_protect_connection_origin ON public.expenses;

DROP TRIGGER IF EXISTS debts_sync_on_terms_change ON public.debts;
DROP TRIGGER IF EXISTS debts_set_updated_at ON public.debts;
DROP TRIGGER IF EXISTS accounts_free_cap ON public.accounts;
DROP TRIGGER IF EXISTS accounts_set_updated_at ON public.accounts;
DROP TRIGGER IF EXISTS account_balances_sync ON public.account_balances;
DROP TRIGGER IF EXISTS goals_pro_only ON public.goals;
DROP TRIGGER IF EXISTS goals_set_updated_at ON public.goals;
DROP TRIGGER IF EXISTS goals_validate_linked_account_space ON public.goals;
DROP TRIGGER IF EXISTS financial_connection_accounts_validate_space
  ON public.financial_connection_accounts;

-- ============================================================================
-- 6. Functions
--
-- public.enforce_pro_only_insert and public.update_updated_at_column stay,
-- category_budgets and other tables still use them.
-- ============================================================================

DROP FUNCTION IF EXISTS public.create_household_invite(TEXT);
DROP FUNCTION IF EXISTS public.accept_household_invite(UUID);
DROP FUNCTION IF EXISTS public.revoke_household_share();
DROP FUNCTION IF EXISTS public.leave_household_share(UUID);

DROP FUNCTION IF EXISTS public.recompute_debt_balance(UUID);
DROP FUNCTION IF EXISTS public.refresh_debt_balances();
DROP FUNCTION IF EXISTS public.refresh_debt_balances(UUID);
DROP FUNCTION IF EXISTS public.sync_debt_from_expenses();
DROP FUNCTION IF EXISTS public.sync_debt_from_terms();
DROP FUNCTION IF EXISTS public.get_debt_payments_due_on(DATE);

DROP FUNCTION IF EXISTS public.enforce_free_account_cap();
DROP FUNCTION IF EXISTS public.sync_account_from_balances();
DROP FUNCTION IF EXISTS public.sync_linked_investment_contribution();
DROP FUNCTION IF EXISTS public.upsert_account_balance(
  UUID, NUMERIC, NUMERIC, DATE, TEXT, NUMERIC, TEXT, NUMERIC
);

DROP FUNCTION IF EXISTS public.invest_goal_surplus(UUID, NUMERIC, DATE, TEXT);
DROP FUNCTION IF EXISTS private.validate_goal_account_space();
DROP FUNCTION IF EXISTS private.validate_goal_space_reference();

DROP FUNCTION IF EXISTS public.ingest_connected_transactions(UUID, JSONB);
DROP FUNCTION IF EXISTS private.protect_expense_connection_origin();
DROP FUNCTION IF EXISTS private.validate_connection_account_space();
DROP FUNCTION IF EXISTS private.validate_expense_connection_space();

-- ============================================================================
-- 7. Foreign keys into the dropped tables
--
-- Looked up by what they reference, not by name, so a constraint named
-- differently in production is still found.
-- ============================================================================

DO $$
DECLARE
  target RECORD;
BEGIN
  FOR target IN
    SELECT child.relname AS table_name, foreign_key.conname AS constraint_name
    FROM pg_catalog.pg_constraint AS foreign_key
    JOIN pg_catalog.pg_class AS child
      ON child.oid = foreign_key.conrelid
    JOIN pg_catalog.pg_namespace AS child_schema
      ON child_schema.oid = child.relnamespace
    JOIN pg_catalog.pg_class AS parent
      ON parent.oid = foreign_key.confrelid
    JOIN pg_catalog.pg_namespace AS parent_schema
      ON parent_schema.oid = parent.relnamespace
    WHERE foreign_key.contype = 'f'
      AND child_schema.nspname = 'public'
      AND child.relname IN ('expenses', 'recurring_expenses')
      AND parent_schema.nspname = 'public'
      AND parent.relname IN ('debts', 'goals', 'accounts', 'financial_connections')
  LOOP
    EXECUTE format(
      'ALTER TABLE public.%I DROP CONSTRAINT %I',
      target.table_name,
      target.constraint_name
    );
  END LOOP;
END;
$$;

-- ============================================================================
-- 8. Tables
--
-- Children before parents. user_ui_preferences goes, feedback_reports stays.
-- ============================================================================

DROP TABLE IF EXISTS public.financial_connection_accounts;
DROP TABLE IF EXISTS public.financial_connections;
DROP TABLE IF EXISTS public.account_balances;
DROP TABLE IF EXISTS public.goals;
DROP TABLE IF EXISTS public.accounts;
DROP TABLE IF EXISTS public.debts;
DROP TABLE IF EXISTS public.no_spend_days;
DROP TABLE IF EXISTS public.user_ui_preferences;
DROP TABLE IF EXISTS public.household_shares;

-- Rollback: the data cannot be restored from SQL, use a backup. The structure
-- is in 20260503000000_add_debts.sql, 20260502000000_add_accounts.sql,
-- 20260501200000_add_goals.sql, 20260807120000_add_no_spend_days.sql,
-- 20260826160000_add_ui_preferences_and_feedback.sql,
-- 20260831151127_add_secure_household_spaces.sql,
-- 20260831163506_add_account_funded_goals_and_investable_surplus.sql and
-- 20260831171142_add_financial_connection_boundary.sql. Restore
-- private.accessible_financial_space_ids() from
-- 20261112110000_hoist_financial_space_policy_check.sql and the budget alert
-- functions from 20261112130000_count_loan_payments_in_budget_alerts.sql.
