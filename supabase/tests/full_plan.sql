-- The full plan tables and the N-period recurrence, against a real database.
-- Access assertions run as the authenticated role. Everything is rolled back.
BEGIN;
SET LOCAL statement_timeout = '15s';
SET LOCAL lock_timeout = '3s';

CREATE TEMP TABLE plan_test_users AS
  SELECT gen_random_uuid() AS owner_id, gen_random_uuid() AS other_id;
GRANT SELECT ON plan_test_users TO authenticated;

INSERT INTO auth.users (id, email)
  SELECT owner_id, owner_id::text || '@example.invalid' FROM plan_test_users
  UNION ALL
  SELECT other_id, other_id::text || '@example.invalid' FROM plan_test_users;

CREATE FUNCTION pg_temp.sign_in(p_user_id UUID, p_method TEXT)
RETURNS TEXT
LANGUAGE sql
AS $$
  SELECT set_config('request.jwt.claims', json_build_object(
    'sub', p_user_id, 'role', 'authenticated',
    'amr', json_build_array(json_build_object(
      'method', p_method,
      'timestamp', extract(epoch FROM now())::bigint
    ))
  )::text, true);
$$;

-- The other account owns an allocation the owner must never reach. The rows
-- are planted with triggers off, the Pro rule is tested on its own below.
SET LOCAL session_replication_role = replica;
INSERT INTO public.plan_allocations (id, user_id, name, kind, amount_minor)
  SELECT '00000000-0000-4000-8000-00000000000b', other_id, 'Theirs', 'fixed', 1
  FROM plan_test_users;
SET LOCAL session_replication_role = origin;

SELECT pg_temp.sign_in(owner_id, 'otp') FROM plan_test_users;
SET LOCAL ROLE authenticated;

DO $$
DECLARE
  owner_uuid UUID;
BEGIN
  SELECT owner_id INTO owner_uuid FROM plan_test_users;

  BEGIN
    INSERT INTO public.budget_plans (user_id, currency) VALUES (owner_uuid, 'EUR');
    RAISE EXCEPTION 'A free account created a plan';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO public.plan_allocations (user_id, name, kind, amount_minor)
    VALUES (owner_uuid, 'Free', 'fixed', 1);
    RAISE EXCEPTION 'A free account created an allocation';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
END;
$$;

RESET ROLE;
INSERT INTO public.subscriptions (
  user_id, stripe_subscription_id, stripe_customer_id, stripe_price_id, status
)
  SELECT owner_id, 'sub_plan_test', 'cus_plan_test', 'price_plan_test', 'active'
  FROM plan_test_users;
SET LOCAL ROLE authenticated;

DO $$
DECLARE
  owner_uuid UUID;
  other_uuid UUID;
  theirs UUID := '00000000-0000-4000-8000-00000000000b';
  bills UUID;
  source UUID;
  schedule UUID;
  row_allocation UUID;
  row_source UUID;
  occurrence_count INTEGER;
  planned_after JSONB;
BEGIN
  SELECT owner_id, other_id INTO owner_uuid, other_uuid FROM plan_test_users;

  INSERT INTO public.budget_plans (user_id, currency) VALUES (owner_uuid, 'EUR');
  INSERT INTO public.payment_sources (user_id, name)
    VALUES (owner_uuid, 'Card') RETURNING id INTO source;
  INSERT INTO public.plan_allocations (user_id, name, kind, amount_minor, payment_source_id)
    VALUES (owner_uuid, 'Insurance', 'reserve', 5000, source) RETURNING id INTO bills;

  IF EXISTS (SELECT 1 FROM public.plan_allocations WHERE user_id = other_uuid) THEN
    RAISE EXCEPTION 'Plan read isolation failed';
  END IF;

  BEGIN
    INSERT INTO public.plan_fundings (user_id, allocation_id, month, amount_minor)
    VALUES (owner_uuid, theirs, '2026-01-01', 1);
    RAISE EXCEPTION 'A funding named another account''s allocation';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO public.expenses (user_id, amount, description, date, allocation_id)
    VALUES (owner_uuid, 1, 'forged', '2026-01-01', theirs);
    RAISE EXCEPTION 'An expense named another account''s allocation';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO public.plan_fundings (user_id, allocation_id, month, amount_minor)
    VALUES (owner_uuid, bills, '2026-01-15', 1);
    RAISE EXCEPTION 'A funding month that is not a first of month was stored';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO public.plan_allocations (user_id, name, kind, cadence, amount_minor)
    VALUES (owner_uuid, 'Weekly rent', 'fixed', 'weekly', 1);
    RAISE EXCEPTION 'A weekly fixed allocation was stored';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  -- A three-year bill that started six years ago has come due three times,
  -- and each row carries the plan links.
  INSERT INTO public.recurring_expenses (
    user_id, amount, description, frequency, interval_count, start_date,
    active, type, allocation_id, payment_source_id
  ) VALUES (
    owner_uuid, 300, 'Passport', 'yearly', 3,
    (CURRENT_DATE - INTERVAL '6 years')::date, true, 'expense', bills, source
  ) RETURNING id INTO schedule;

  SELECT count(*) INTO occurrence_count
  FROM public.expenses WHERE recurring_expense_id = schedule;
  IF occurrence_count <> 3 THEN
    RAISE EXCEPTION 'Expected 3 occurrences, found %', occurrence_count;
  END IF;
  SELECT allocation_id, payment_source_id INTO row_allocation, row_source
  FROM public.expenses WHERE recurring_expense_id = schedule LIMIT 1;
  IF row_allocation IS DISTINCT FROM bills OR row_source IS DISTINCT FROM source THEN
    RAISE EXCEPTION 'Generated rows lost their plan links';
  END IF;

  -- Deleting a source or an allocation unlinks the ledger, never deletes it.
  DELETE FROM public.payment_sources WHERE id = source;
  DELETE FROM public.plan_allocations WHERE id = bills;
  SELECT count(*) INTO occurrence_count FROM public.expenses
  WHERE recurring_expense_id = schedule
    AND allocation_id IS NULL AND payment_source_id IS NULL
    AND user_id = owner_uuid;
  IF occurrence_count <> 3 THEN
    RAISE EXCEPTION 'Deleting an allocation touched the ledger';
  END IF;

  INSERT INTO public.plan_snapshots (user_id, month, planned, actual)
  VALUES (owner_uuid, '2026-01-01', '{"v":1}', '{"a":1}');
  UPDATE public.plan_snapshots SET planned = '{"v":2}', actual = '{"a":2}'
  WHERE user_id = owner_uuid
  RETURNING planned INTO planned_after;
  IF planned_after <> '{"v":1}'::jsonb THEN
    RAISE EXCEPTION 'A closed month''s plan was rewritten';
  END IF;
END;
$$;

-- A password session reaches none of it.
RESET ROLE;
SELECT pg_temp.sign_in(owner_id, 'password') FROM plan_test_users;
SET LOCAL ROLE authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.budget_plans)
     OR EXISTS (SELECT 1 FROM public.plan_snapshots) THEN
    RAISE EXCEPTION 'A password session read the plan';
  END IF;
END;
$$;

RESET ROLE;

DO $$
BEGIN
  IF public.calculate_next_occurrence('monthly', '2026-02-28', '2026-01-31', 1) <> '2026-03-31'
     OR public.calculate_next_occurrence('quarterly', '2026-01-31', '2026-01-31', 2) <> '2026-07-31'
     OR public.calculate_next_occurrence('yearly', '2024-02-29', '2024-02-29', 3) <> '2027-02-28'
     OR public.calculate_next_occurrence('yearly', '2027-02-28', '2024-02-29', 1) <> '2028-02-29'
     OR public.calculate_next_occurrence('weekly', '2026-01-01', '2026-01-01', 2) <> '2026-01-15' THEN
    RAISE EXCEPTION 'Recurrence dates drifted';
  END IF;
END;
$$;

-- The bill reminders follow the same interval, and still run at all.
SELECT set_config('request.jwt.claim.role', 'service_role', true);
DO $$
DECLARE
  schedule public.recurring_expenses%ROWTYPE;
BEGIN
  SELECT * INTO schedule FROM public.recurring_expenses
  WHERE description = 'Passport' AND user_id = (SELECT owner_id FROM plan_test_users);
  IF NOT EXISTS (
    SELECT 1 FROM public.get_recurring_due_on(
      (schedule.start_date + INTERVAL '9 years')::date
    ) WHERE recurring_expense_id = schedule.id
  ) THEN
    RAISE EXCEPTION 'A three-year bill was not due after three years';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.get_recurring_due_on(
      (schedule.start_date + INTERVAL '7 years')::date
    ) WHERE recurring_expense_id = schedule.id
  ) THEN
    RAISE EXCEPTION 'A three-year bill was due after one year';
  END IF;
END;
$$;

ROLLBACK;
SELECT 'Full plan checks passed; all fixtures rolled back' AS result;
