-- The optional full plan: allocations, payment sources, monthly fundings and
-- frozen month snapshots. See docs/full-plan.md for the calculation rules.
--
-- Additive for clients: no column is dropped or retyped and every new column
-- is nullable or defaulted, so installed PWAs keep working. Apply it before
-- the frontend that reads these tables is deployed.
--
-- Amounts in the new tables are integer minor units (cents, yen). The ledger
-- keeps its exact NUMERIC amounts, old clients still read and write them.
--
-- Ownership of every reference is a composite foreign key on (id, user_id),
-- so a row cannot point at another account, whatever policy lets it in.

-- ============================================================================
-- 1. Tables
-- ============================================================================

CREATE TABLE public.budget_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid()
    REFERENCES auth.users(id) ON DELETE CASCADE,
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  allowance_period TEXT NOT NULL DEFAULT 'monthly'
    CHECK (allowance_period IN ('weekly', 'monthly')),
  -- The currency whose minor unit the amounts are stored in.
  currency TEXT NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id)
);

CREATE TABLE public.payment_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid()
    REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 60),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (id, user_id)
);

CREATE TABLE public.plan_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid()
    REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 60),
  icon TEXT CHECK (char_length(icon) <= 16),
  kind TEXT NOT NULL
    CHECK (kind IN ('fixed', 'flexible', 'reserve', 'investment', 'goal')),
  cadence TEXT NOT NULL DEFAULT 'monthly'
    CHECK (cadence IN ('weekly', 'monthly')),
  amount_minor BIGINT NOT NULL
    CHECK (amount_minor BETWEEN 0 AND 1000000000),
  payment_source_id UUID,
  -- What was already set aside on starts_on. Nothing before that day counts.
  opening_minor BIGINT NOT NULL DEFAULT 0
    CHECK (opening_minor BETWEEN 0 AND 100000000000),
  starts_on DATE NOT NULL DEFAULT CURRENT_DATE,
  target_minor BIGINT CHECK (target_minor BETWEEN 1 AND 100000000000),
  target_date DATE,
  position INTEGER NOT NULL DEFAULT 0,
  is_archived BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (id, user_id),
  -- Only spending money is handed out by the week.
  CHECK (cadence = 'monthly' OR kind = 'flexible'),
  FOREIGN KEY (payment_source_id, user_id)
    REFERENCES public.payment_sources (id, user_id)
    ON DELETE SET NULL (payment_source_id)
);

-- One row per allocation and month: the transfer the user confirmed on payday.
CREATE TABLE public.plan_fundings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid()
    REFERENCES auth.users(id) ON DELETE CASCADE,
  allocation_id UUID NOT NULL,
  month DATE NOT NULL CHECK (EXTRACT(DAY FROM month) = 1),
  amount_minor BIGINT NOT NULL
    CHECK (amount_minor BETWEEN 0 AND 100000000000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (allocation_id, month),
  FOREIGN KEY (allocation_id, user_id)
    REFERENCES public.plan_allocations (id, user_id) ON DELETE CASCADE
);

-- A closed month. `planned` is written once, `actual` follows late edits.
CREATE TABLE public.plan_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid()
    REFERENCES auth.users(id) ON DELETE CASCADE,
  month DATE NOT NULL CHECK (EXTRACT(DAY FROM month) = 1),
  planned JSONB NOT NULL CHECK (pg_column_size(planned) <= 65536),
  actual JSONB NOT NULL CHECK (pg_column_size(actual) <= 65536),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, month)
);

CREATE INDEX payment_sources_user_idx ON public.payment_sources (user_id);
CREATE INDEX plan_allocations_user_idx ON public.plan_allocations (user_id);
CREATE INDEX plan_allocations_source_idx
  ON public.plan_allocations (payment_source_id, user_id);
CREATE INDEX plan_fundings_user_month_idx
  ON public.plan_fundings (user_id, month);
CREATE INDEX plan_fundings_allocation_idx
  ON public.plan_fundings (allocation_id, user_id);

-- ============================================================================
-- 2. Access: the same space check, owner guard and Pro rule as the budgets
-- ============================================================================

ALTER TABLE public.budget_plans ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner can manage budget plan" ON public.budget_plans
  FOR ALL TO authenticated
  USING (user_id IN (SELECT private.accessible_financial_space_ids()))
  WITH CHECK ((SELECT private.can_access_financial_space(user_id)));

REVOKE ALL ON TABLE public.budget_plans FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.budget_plans
  TO authenticated, service_role;

CREATE TRIGGER a0_refuse_foreign_owner
  BEFORE INSERT OR UPDATE ON public.budget_plans
  FOR EACH ROW EXECUTE FUNCTION private.refuse_foreign_owner();

CREATE TRIGGER budget_plans_set_updated_at
  BEFORE UPDATE ON public.budget_plans
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.payment_sources ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner can manage payment sources" ON public.payment_sources
  FOR ALL TO authenticated
  USING (user_id IN (SELECT private.accessible_financial_space_ids()))
  WITH CHECK ((SELECT private.can_access_financial_space(user_id)));

REVOKE ALL ON TABLE public.payment_sources FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.payment_sources
  TO authenticated, service_role;

CREATE TRIGGER a0_refuse_foreign_owner
  BEFORE INSERT OR UPDATE ON public.payment_sources
  FOR EACH ROW EXECUTE FUNCTION private.refuse_foreign_owner();

CREATE TRIGGER payment_sources_set_updated_at
  BEFORE UPDATE ON public.payment_sources
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.plan_allocations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner can manage plan allocations" ON public.plan_allocations
  FOR ALL TO authenticated
  USING (user_id IN (SELECT private.accessible_financial_space_ids()))
  WITH CHECK ((SELECT private.can_access_financial_space(user_id)));

REVOKE ALL ON TABLE public.plan_allocations FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.plan_allocations
  TO authenticated, service_role;

CREATE TRIGGER a0_refuse_foreign_owner
  BEFORE INSERT OR UPDATE ON public.plan_allocations
  FOR EACH ROW EXECUTE FUNCTION private.refuse_foreign_owner();

CREATE TRIGGER plan_allocations_set_updated_at
  BEFORE UPDATE ON public.plan_allocations
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.plan_fundings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner can manage plan fundings" ON public.plan_fundings
  FOR ALL TO authenticated
  USING (user_id IN (SELECT private.accessible_financial_space_ids()))
  WITH CHECK ((SELECT private.can_access_financial_space(user_id)));

REVOKE ALL ON TABLE public.plan_fundings FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.plan_fundings
  TO authenticated, service_role;

CREATE TRIGGER a0_refuse_foreign_owner
  BEFORE INSERT OR UPDATE ON public.plan_fundings
  FOR EACH ROW EXECUTE FUNCTION private.refuse_foreign_owner();

CREATE TRIGGER plan_fundings_set_updated_at
  BEFORE UPDATE ON public.plan_fundings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.plan_snapshots ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner can manage plan snapshots" ON public.plan_snapshots
  FOR ALL TO authenticated
  USING (user_id IN (SELECT private.accessible_financial_space_ids()))
  WITH CHECK ((SELECT private.can_access_financial_space(user_id)));

REVOKE ALL ON TABLE public.plan_snapshots FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.plan_snapshots
  TO authenticated, service_role;

CREATE TRIGGER a0_refuse_foreign_owner
  BEFORE INSERT OR UPDATE ON public.plan_snapshots
  FOR EACH ROW EXECUTE FUNCTION private.refuse_foreign_owner();

CREATE TRIGGER plan_snapshots_set_updated_at
  BEFORE UPDATE ON public.plan_snapshots
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Insert only, a lapsed Pro user keeps and edits the plan they built.
CREATE TRIGGER budget_plans_pro_only
  BEFORE INSERT ON public.budget_plans
  FOR EACH ROW EXECUTE FUNCTION public.enforce_pro_only_insert();

CREATE TRIGGER plan_allocations_pro_only
  BEFORE INSERT ON public.plan_allocations
  FOR EACH ROW EXECUTE FUNCTION public.enforce_pro_only_insert();

-- A snapshot answers "what was the plan", so the plan half never changes.
CREATE FUNCTION private.keep_snapshot_plan()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.planned := OLD.planned;
  NEW.month := OLD.month;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.keep_snapshot_plan()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER plan_snapshots_keep_plan
  BEFORE UPDATE ON public.plan_snapshots
  FOR EACH ROW EXECUTE FUNCTION private.keep_snapshot_plan();

-- ============================================================================
-- 3. Links from the ledger
-- ============================================================================

ALTER TABLE public.categories
  ADD COLUMN allocation_id UUID,
  ADD CONSTRAINT categories_allocation_fkey
    FOREIGN KEY (allocation_id, user_id)
    REFERENCES public.plan_allocations (id, user_id)
    ON DELETE SET NULL (allocation_id);

ALTER TABLE public.recurring_expenses
  ADD COLUMN allocation_id UUID,
  ADD COLUMN payment_source_id UUID,
  ADD COLUMN interval_count INTEGER NOT NULL DEFAULT 1
    CHECK (interval_count BETWEEN 1 AND 10),
  ADD CONSTRAINT recurring_expenses_allocation_fkey
    FOREIGN KEY (allocation_id, user_id)
    REFERENCES public.plan_allocations (id, user_id)
    ON DELETE SET NULL (allocation_id),
  ADD CONSTRAINT recurring_expenses_payment_source_fkey
    FOREIGN KEY (payment_source_id, user_id)
    REFERENCES public.payment_sources (id, user_id)
    ON DELETE SET NULL (payment_source_id);

-- confirmed_at: the user said this scheduled income arrived. The cron writes
-- the row on its due date whether or not the money came.
ALTER TABLE public.expenses
  ADD COLUMN allocation_id UUID,
  ADD COLUMN payment_source_id UUID,
  ADD COLUMN confirmed_at TIMESTAMPTZ,
  ADD CONSTRAINT expenses_allocation_fkey
    FOREIGN KEY (allocation_id, user_id)
    REFERENCES public.plan_allocations (id, user_id)
    ON DELETE SET NULL (allocation_id),
  ADD CONSTRAINT expenses_payment_source_fkey
    FOREIGN KEY (payment_source_id, user_id)
    REFERENCES public.payment_sources (id, user_id)
    ON DELETE SET NULL (payment_source_id);

CREATE INDEX categories_allocation_idx
  ON public.categories (allocation_id, user_id)
  WHERE allocation_id IS NOT NULL;
CREATE INDEX recurring_expenses_allocation_idx
  ON public.recurring_expenses (allocation_id, user_id)
  WHERE allocation_id IS NOT NULL;
CREATE INDEX recurring_expenses_payment_source_idx
  ON public.recurring_expenses (payment_source_id, user_id)
  WHERE payment_source_id IS NOT NULL;
CREATE INDEX expenses_allocation_idx
  ON public.expenses (allocation_id, user_id)
  WHERE allocation_id IS NOT NULL;
CREATE INDEX expenses_payment_source_idx
  ON public.expenses (payment_source_id, user_id)
  WHERE payment_source_id IS NOT NULL;

-- ============================================================================
-- 4. Every N periods, for multi-year bills
--
-- Same bodies as 20260822000000 with the interval passed through and the plan
-- links copied onto the generated row. advanceOccurrence in
-- src/constants/recurring.ts mirrors the date arithmetic.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.calculate_next_occurrence(
  p_frequency  TEXT,
  p_from_date  DATE,
  p_start_date DATE,
  p_interval_count INTEGER
)
RETURNS DATE
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $function$
DECLARE
  v_months        INT;
  v_anchor_day    INT;
  v_month_start   DATE;
  v_days_in_month INT;
BEGIN
  IF p_from_date < p_start_date THEN
    RETURN p_start_date;
  END IF;

  -- Week-based cadences are exact intervals; there is no month to clamp into.
  IF p_frequency = 'weekly' THEN
    RETURN p_from_date + 7 * p_interval_count;
  END IF;

  IF p_frequency = 'biweekly' THEN
    RETURN p_from_date + 14 * p_interval_count;
  END IF;

  v_months := p_interval_count * CASE p_frequency
    WHEN 'quarterly' THEN 3
    WHEN 'yearly'    THEN 12
    ELSE 1
  END;

  -- The anchor is the start date's day-of-month, NOT the previous
  -- occurrence's. Clamping into a short month is then a per-occurrence
  -- adjustment that the following month recovers from, rather than a
  -- permanent shift: 31 Jan → 28 Feb → 31 Mar.
  v_anchor_day  := EXTRACT(DAY FROM p_start_date)::INT;
  v_month_start := (
    date_trunc('month', p_from_date) + (v_months || ' months')::INTERVAL
  )::DATE;
  v_days_in_month := EXTRACT(
    DAY FROM (date_trunc('month', v_month_start) + INTERVAL '1 month - 1 day')
  )::INT;

  RETURN v_month_start + (LEAST(v_anchor_day, v_days_in_month) - 1);
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.calculate_next_occurrence(TEXT, DATE, DATE, INTEGER)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.calculate_next_occurrence(TEXT, DATE, DATE, INTEGER)
  TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.check_recurring_expenses()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $function$
DECLARE
    next_date  DATE;
    last_date  DATE;
    iterations INT := 0;
BEGIN
    -- Fire on INSERT, or on UPDATE that changes scheduling fields. The
    -- last_generated_date UPDATE below re-fires this trigger but fails this
    -- condition, which is what terminates the recursion.
    IF NOT (
        TG_OP = 'INSERT'
        OR (TG_OP = 'UPDATE' AND (
            NEW.active <> OLD.active
            OR NEW.start_date <> OLD.start_date
            OR NEW.frequency <> OLD.frequency
            OR NEW.interval_count <> OLD.interval_count
        ))
    ) THEN
        RETURN NEW;
    END IF;

    IF NEW.active IS DISTINCT FROM true THEN
        RETURN NEW;
    END IF;

    IF NEW.last_generated_date IS NOT NULL THEN
        next_date := public.calculate_next_occurrence(
            NEW.frequency, NEW.last_generated_date, NEW.start_date,
            NEW.interval_count
        );
    ELSE
        next_date := NEW.start_date;
    END IF;

    WHILE next_date <= CURRENT_DATE
      AND iterations < 52
      AND (NEW.end_date IS NULL OR next_date <= NEW.end_date)
    LOOP
        INSERT INTO public.expenses (
            amount, description, category_id, date, user_id,
            recurring_expense_id, type, allocation_id, payment_source_id
        ) VALUES (
            NEW.amount, NEW.description, NEW.category_id, next_date,
            NEW.user_id, NEW.id, NEW.type, NEW.allocation_id,
            NEW.payment_source_id
        )
        ON CONFLICT ON CONSTRAINT expenses_recurring_date_unique DO NOTHING;

        last_date  := next_date;
        iterations := iterations + 1;
        next_date  := public.calculate_next_occurrence(
            NEW.frequency, next_date, NEW.start_date, NEW.interval_count
        );
    END LOOP;

    IF last_date IS NOT NULL THEN
        UPDATE public.recurring_expenses
        SET last_generated_date = last_date
        WHERE id = NEW.id;
    END IF;

    RETURN NEW;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.check_recurring_expenses() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.process_all_recurring_expenses(
  p_target_date DATE DEFAULT CURRENT_DATE
)
RETURNS TABLE(generated_count INTEGER, processed_recurring_ids UUID[])
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_recurring       RECORD;
  v_next_date       DATE;
  v_generated_count INT := 0;
  v_processed_ids   UUID[] := ARRAY[]::UUID[];
  v_iteration_limit INT := 52;
  v_iteration_count INT;
  v_inserted        INT;
BEGIN
  IF current_setting('request.jwt.claim.role', true) IS DISTINCT FROM 'service_role'
     AND current_user NOT IN ('service_role', 'postgres') THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  IF p_target_date > CURRENT_DATE + INTERVAL '1 year' THEN
    RAISE EXCEPTION 'target_date cannot be more than 1 year in the future';
  END IF;

  FOR v_recurring IN
    SELECT re.*
    FROM public.recurring_expenses re
    WHERE re.active = true
      AND re.start_date <= p_target_date
      -- An ended schedule may still owe occurrences between its last
      -- generated date and its end date. Comparing end_date to the target
      -- date dropped those silently; comparing it to the point generation
      -- actually reached keeps them. The WHILE loop below still refuses to
      -- generate past end_date.
      AND (
        re.end_date IS NULL
        OR re.end_date >= COALESCE(re.last_generated_date, re.start_date)
      )
    ORDER BY re.user_id, re.created_at
    FOR UPDATE SKIP LOCKED
  LOOP
    v_iteration_count := 0;

    IF v_recurring.last_generated_date IS NOT NULL THEN
      v_next_date := public.calculate_next_occurrence(
        v_recurring.frequency,
        v_recurring.last_generated_date,
        v_recurring.start_date,
        v_recurring.interval_count
      );
    ELSE
      v_next_date := v_recurring.start_date;
    END IF;

    WHILE v_next_date <= p_target_date
      AND v_iteration_count < v_iteration_limit
      AND (v_recurring.end_date IS NULL OR v_next_date <= v_recurring.end_date)
    LOOP
      -- Let the unique constraint arbitrate rather than a read-then-write,
      -- which two concurrent runs can both pass before either inserts.
      INSERT INTO public.expenses (
        user_id, amount, description, date,
        category_id, recurring_expense_id, type,
        allocation_id, payment_source_id
      ) VALUES (
        v_recurring.user_id, v_recurring.amount, v_recurring.description,
        v_next_date, v_recurring.category_id, v_recurring.id, v_recurring.type,
        v_recurring.allocation_id, v_recurring.payment_source_id
      )
      ON CONFLICT ON CONSTRAINT expenses_recurring_date_unique DO NOTHING;

      GET DIAGNOSTICS v_inserted = ROW_COUNT;
      IF v_inserted > 0 THEN
        v_generated_count := v_generated_count + 1;
      END IF;

      UPDATE public.recurring_expenses
      SET last_generated_date = v_next_date
      WHERE id = v_recurring.id;

      v_iteration_count := v_iteration_count + 1;

      v_next_date := public.calculate_next_occurrence(
        v_recurring.frequency,
        v_next_date,
        v_recurring.start_date,
        v_recurring.interval_count
      );
    END LOOP;

    IF v_iteration_count > 0 THEN
      v_processed_ids := array_append(v_processed_ids, v_recurring.id);
    END IF;
  END LOOP;

  RETURN QUERY SELECT v_generated_count, v_processed_ids;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.process_all_recurring_expenses(DATE) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.process_all_recurring_expenses(DATE) TO service_role;

-- The bill reminders ask the same question, so they need the interval too.
CREATE OR REPLACE FUNCTION public.get_recurring_due_on(p_target_date DATE)
RETURNS TABLE(user_id UUID, recurring_expense_id UUID, description TEXT, amount NUMERIC, default_currency TEXT)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF current_setting('request.jwt.claim.role', true) IS DISTINCT FROM 'service_role'
     AND current_user <> 'service_role' THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  RETURN QUERY
  SELECT
    re.user_id,
    re.id AS recurring_expense_id,
    re.description,
    re.amount,
    COALESCE(ub.default_currency, 'EUR') AS default_currency
  FROM recurring_expenses re
  LEFT JOIN user_budgets ub ON ub.user_id = re.user_id
  WHERE re.active = true
    AND re.start_date <= p_target_date
    AND (re.end_date IS NULL OR re.end_date >= p_target_date)
    AND CASE
      WHEN re.last_generated_date IS NOT NULL THEN
        calculate_next_occurrence(
          re.frequency, re.last_generated_date, re.start_date, re.interval_count
        )
      ELSE
        re.start_date
    END = p_target_date;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.get_recurring_due_on(DATE) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.get_recurring_due_on(DATE) TO service_role;

DROP FUNCTION public.calculate_next_occurrence(TEXT, DATE, DATE);

-- ============================================================================
-- 5. The simple monthly budget is not what a full plan is measured against,
--    so its push alerts stand down while the plan is on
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
      AND NOT EXISTS (
        SELECT 1 FROM public.budget_plans bp
        WHERE bp.user_id = ub.user_id AND bp.is_enabled
      )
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
      AND NOT EXISTS (
        SELECT 1 FROM public.budget_plans bp
        WHERE bp.user_id = ub.user_id AND bp.is_enabled
      )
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
