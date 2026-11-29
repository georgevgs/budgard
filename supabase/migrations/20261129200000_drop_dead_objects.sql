-- Drops what the 2026-11-29 feature cut and household sharing left behind,
-- and indexes a wider one already serves or nothing has used. Every object
-- here was checked against the app, the edge functions, the cron jobs and the
-- other SQL objects.
--
-- recurring_expenses.linked_account_id and its index stay until every device
-- runs 2.15.0 or later, a later migration drops them. Older bundles still send
-- it on every recurring save.
--
-- No cascade: a dependent object this file does not know about stops the
-- migration instead of being removed silently. IF EXISTS keeps a fresh replay
-- and production on the same path.

-- 1. Policies that name a column about to go. One person is always the actor
-- in their own space, so created_by and dismissed_by say nothing user_id does
-- not. The rest of each check is as written in
-- 20261129100000_drop_removed_features.sql and
-- 20260831162712_add_recurring_reconciliation.sql.

ALTER POLICY "Household can create expenses" ON public.expenses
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

ALTER POLICY "Household can manage recurring suggestion dismissals"
  ON public.recurring_suggestion_dismissals
  WITH CHECK ((SELECT private.can_access_financial_space(user_id)));

-- 2. Trigger and functions nothing calls. The cron runs
-- process_all_recurring_expenses and the insert trigger generates inline, so
-- the per-user processor has no caller. get_weekly_recap_push_users was
-- dropped in 20260517100850 and recreated by mistake in 20260822000000.

DROP TRIGGER IF EXISTS expenses_keep_creator ON public.expenses;
DROP FUNCTION IF EXISTS private.prevent_expense_creator_change();
DROP FUNCTION IF EXISTS public.process_recurring_expenses(UUID, DATE);
DROP FUNCTION IF EXISTS public.get_upcoming_recurring_expenses(UUID, INTEGER);
DROP FUNCTION IF EXISTS public.get_weekly_recap_push_users(DATE);

-- 3. Reconciliation only meets statement imports now. Same body as
-- 20260831162712_add_recurring_reconciliation.sql with 'connection' removed.
-- CREATE OR REPLACE keeps the existing grants.

CREATE OR REPLACE FUNCTION public.reconcile_recurring_imports(p_owner_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  candidate RECORD;
  deleted_count INTEGER;
  reconciled_count INTEGER := 0;
BEGIN
  IF auth.role() <> 'service_role'
     AND (
       auth.uid() IS NULL
       OR NOT private.can_access_financial_space(p_owner_id)
     ) THEN
    RAISE EXCEPTION 'Not authorized for this financial space'
      USING ERRCODE = '42501';
  END IF;

  FOR candidate IN
    SELECT DISTINCT ON (imported.id)
      imported.id AS imported_id,
      generated.id AS generated_id,
      generated.recurring_expense_id AS recurring_id
    FROM public.expenses AS imported
    JOIN public.expenses AS generated
      ON generated.user_id = imported.user_id
      AND generated.type = imported.type
      AND generated.recurring_expense_id IS NOT NULL
      AND generated.id <> imported.id
      AND abs(generated.amount - imported.amount) < 0.01
      AND lower(COALESCE(generated.merchant_name, generated.description))
        = lower(COALESCE(imported.merchant_name, imported.description))
      AND abs(generated.date - imported.date) <= 3
    WHERE imported.user_id = p_owner_id
      AND imported.review_status = 'pending'
      AND imported.review_reason = 'import'
      AND imported.recurring_expense_id IS NULL
    ORDER BY
      imported.id,
      abs(generated.date - imported.date),
      generated.created_at
  LOOP
    DELETE FROM public.expenses
    WHERE id = candidate.generated_id
      AND user_id = p_owner_id;
    GET DIAGNOSTICS deleted_count = ROW_COUNT;

    IF deleted_count = 0 THEN
      CONTINUE;
    END IF;

    UPDATE public.expenses
    SET recurring_expense_id = candidate.recurring_id
    WHERE id = candidate.imported_id
      AND user_id = p_owner_id;
    reconciled_count := reconciled_count + 1;
  END LOOP;

  RETURN reconciled_count;
END;
$$;

-- 4. Checks lose the values only removed features wrote. Each ADD validates
-- every row, so a stray row stops the migration rather than being kept.

ALTER TABLE public.expenses
  DROP CONSTRAINT IF EXISTS expenses_debt_payment_consistency;

ALTER TABLE public.expenses DROP CONSTRAINT IF EXISTS expenses_type_check;
ALTER TABLE public.expenses ADD CONSTRAINT expenses_type_check
  CHECK (type IN ('expense', 'income'));

ALTER TABLE public.recurring_expenses
  DROP CONSTRAINT IF EXISTS recurring_expenses_type_check;
ALTER TABLE public.recurring_expenses ADD CONSTRAINT recurring_expenses_type_check
  CHECK (type IN ('expense', 'income'));

ALTER TABLE public.expenses
  DROP CONSTRAINT IF EXISTS expenses_review_reason_check;
ALTER TABLE public.expenses ADD CONSTRAINT expenses_review_reason_check
  CHECK (review_reason IS NULL OR review_reason = 'import');

ALTER TABLE public.product_events
  DROP CONSTRAINT IF EXISTS product_events_event_name_check;
ALTER TABLE public.product_events ADD CONSTRAINT product_events_event_name_check
  CHECK (event_name IN (
    'app_opened',
    'today_ready',
    'monthly_position_opened',
    'onboarding_started',
    'onboarding_categories_submitted',
    'onboarding_first_expense_submitted',
    'onboarding_completed',
    'monthly_budget_saved',
    'recurring_expense_created',
    'quick_add_opened',
    'quick_add_submitted',
    'activity_opened',
    'trends_opened',
    'plan_opened',
    'review_opened',
    'settings_opened',
    'receipt_scan_completed',
    'statement_import_completed',
    'csv_export_completed',
    'data_export_completed'
  ));

-- 5. Indexes. The first five are covered by a unique or wider index that
-- leads with the same column, expenses_user_type_date_idx is a strict prefix
-- of expenses_user_type_history_cursor_idx, and the last three have no scan
-- on production since they were created.

DROP INDEX IF EXISTS public.idx_categories_user_id;
DROP INDEX IF EXISTS public.category_budgets_user_id_idx;
DROP INDEX IF EXISTS public.idx_recurring_expenses_user_id;
DROP INDEX IF EXISTS public.feedback_reports_user_id_idx;
DROP INDEX IF EXISTS public.idx_expenses_recurring_expense_id;
DROP INDEX IF EXISTS public.expenses_user_type_date_idx;
DROP INDEX IF EXISTS public.expenses_excluded_idx;
DROP INDEX IF EXISTS public.expenses_user_merchant_idx;
DROP INDEX IF EXISTS public.product_events_name_occurred_idx;

-- 6. Columns. Their own indexes, foreign keys, checks and comments go with
-- them: expenses_debt_id_idx, expenses_debt_history_cursor_idx,
-- expenses_goal_id_idx, expenses_external_transaction_unique_idx,
-- expenses_external_transaction_id_check,
-- expenses_savings_allocation_amount_check, expenses_created_by_fkey,
-- expenses_created_by_idx,
-- recurring_suggestion_dismissals_dismissed_by_fkey,
-- recurring_suggestion_dismissals_actor_idx and valid_reminder_hour.
-- The notification settings live in user_notification_settings.

ALTER TABLE public.expenses
  DROP COLUMN IF EXISTS debt_id,
  DROP COLUMN IF EXISTS goal_id,
  DROP COLUMN IF EXISTS financial_connection_id,
  DROP COLUMN IF EXISTS external_transaction_id,
  DROP COLUMN IF EXISTS savings_allocation_amount,
  DROP COLUMN IF EXISTS created_by;

ALTER TABLE public.recurring_suggestion_dismissals
  DROP COLUMN IF EXISTS dismissed_by;

ALTER TABLE public.user_budgets
  DROP COLUMN IF EXISTS daily_reminder_hour,
  DROP COLUMN IF EXISTS notification_preferences;

-- Rollback: every dropped column held no data on 2026-11-29 except
-- created_by and dismissed_by, which equalled user_id; restore those from a
-- backup. Structure: 20250104165613_remote_schema.sql (debt_id,
-- savings_allocation_amount, the type checks),
-- 20260831151127 (created_by, its trigger and function, user_notification
-- split), 20260831162712 (dismissed_by, reconcile_recurring_imports),
-- 20260831171142 (connection columns), 20261004171713 (event vocabulary),
-- 20260423211108 (daily_reminder_hour), 20260822000000 (the recap and
-- upcoming functions), 20260405000000 (process_recurring_expenses), and the
-- index definitions in the migrations named by docs/schema-map.md.
