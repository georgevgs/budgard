-- Runs as the database administrator, but every access assertion runs with
-- the real authenticated role. Fixtures and all writes are rolled back.
BEGIN;
SET LOCAL statement_timeout = '15s';
SET LOCAL lock_timeout = '3s';

CREATE TEMP TABLE security_test_users AS
  SELECT gen_random_uuid() AS owner_id, gen_random_uuid() AS other_id;
GRANT SELECT ON security_test_users TO authenticated, service_role;

INSERT INTO auth.users (id, email)
  SELECT owner_id, owner_id::text || '@example.invalid' FROM security_test_users
  UNION ALL
  SELECT other_id, other_id::text || '@example.invalid' FROM security_test_users;

INSERT INTO public.push_subscriptions (user_id, endpoint, p256dh, auth)
  SELECT other_id, 'https://web.push.apple.com/' || other_id::text,
         repeat('B', 87), repeat('A', 22)
  FROM security_test_users;

INSERT INTO public.categories (user_id, name, type, color, icon)
  SELECT owner_id, 'Security fixture owner', 'expense', 'primary', 'Tag'
  FROM security_test_users
  UNION ALL
  SELECT other_id, 'Security fixture other', 'expense', 'primary', 'Tag'
  FROM security_test_users;

INSERT INTO storage.objects (bucket_id, name)
  SELECT 'receipts', owner_id::text || '/security-fixture.jpg'
  FROM security_test_users
  UNION ALL
  SELECT 'receipts', other_id::text || '/security-fixture.jpg'
  FROM security_test_users;

-- A real access token: sub, role, email and the amr entry GoTrue writes for
-- the method that established the session. Budgard only issues email codes
-- and links, so 'password' marks a session the app never created.
CREATE FUNCTION pg_temp.sign_in(p_user_id UUID, p_method TEXT)
RETURNS TEXT
LANGUAGE sql
AS $$
  SELECT set_config('request.jwt.claims', json_build_object(
    'sub', p_user_id, 'role', 'authenticated',
    'email', p_user_id::text || '@example.invalid',
    'amr', json_build_array(json_build_object(
      'method', p_method,
      'timestamp', extract(epoch FROM now())::bigint
    ))
  )::text, true);
$$;

SELECT pg_temp.sign_in(owner_id, 'otp') FROM security_test_users;
SET LOCAL ROLE authenticated;

DO $$
DECLARE
  owner_uuid UUID;
  other_uuid UUID;
  bad_endpoint TEXT;
BEGIN
  SELECT owner_id, other_id INTO owner_uuid, other_uuid FROM security_test_users;

  IF (SELECT count(*) FROM public.categories WHERE user_id = owner_uuid) <> 1
     OR EXISTS (SELECT 1 FROM public.categories WHERE user_id = other_uuid) THEN
    RAISE EXCEPTION 'Finance read isolation failed';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM storage.objects WHERE name = owner_uuid::text || '/security-fixture.jpg')
     OR EXISTS (SELECT 1 FROM storage.objects WHERE name = other_uuid::text || '/security-fixture.jpg') THEN
    RAISE EXCEPTION 'Receipt read isolation failed';
  END IF;

  IF EXISTS (SELECT 1 FROM public.push_subscriptions WHERE user_id = other_uuid) THEN
    RAISE EXCEPTION 'Push read isolation failed';
  END IF;

  -- Suggestion dismissal uses the same UPSERT on both the insert and conflict
  -- paths, so the authenticated role needs both table privileges.
  INSERT INTO public.recurring_suggestion_dismissals (user_id, fingerprint)
  VALUES (owner_uuid, 'security-fixture')
  ON CONFLICT (user_id, fingerprint) DO UPDATE
    SET fingerprint = EXCLUDED.fingerprint;

  INSERT INTO public.recurring_suggestion_dismissals (user_id, fingerprint)
  VALUES (owner_uuid, 'security-fixture')
  ON CONFLICT (user_id, fingerprint) DO UPDATE
    SET fingerprint = EXCLUDED.fingerprint;

  BEGIN
    INSERT INTO public.recurring_suggestion_dismissals (user_id, fingerprint)
    VALUES (other_uuid, 'forged-security-fixture')
    ON CONFLICT (user_id, fingerprint) DO UPDATE
      SET fingerprint = EXCLUDED.fingerprint;
    RAISE EXCEPTION 'Cross-user suggestion dismissal was accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    INSERT INTO public.push_subscriptions (user_id, endpoint, p256dh, auth)
    VALUES (other_uuid, 'https://web.push.apple.com/forged-' || owner_uuid::text, repeat('B', 87), repeat('A', 22));
    RAISE EXCEPTION 'Cross-user push insert was accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    INSERT INTO storage.objects (bucket_id, name)
    VALUES ('receipts', other_uuid::text || '/forged-fixture.jpg');
    RAISE EXCEPTION 'Cross-user receipt insert was accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  -- A UUID without a letter has no upper-case spelling to refuse.
  IF upper(owner_uuid::text) <> owner_uuid::text THEN
    BEGIN
      INSERT INTO storage.objects (bucket_id, name)
      VALUES ('receipts', upper(owner_uuid::text) || '/security-upper.jpg');
      RAISE EXCEPTION 'An upper-case receipt folder was accepted';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
  END IF;

  BEGIN
    UPDATE storage.objects SET name = other_uuid::text || '/moved.jpg'
      WHERE name = owner_uuid::text || '/security-fixture.jpg';
    RAISE EXCEPTION 'A receipt moved into another account''s folder';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  FOREACH bad_endpoint IN ARRAY ARRAY[
    'https://127.0.0.1/private',
    'https://169.254.169.254/latest/meta-data',
    'https://attacker.example/push',
    'https://fcm.googleapis.com.attacker.example/push',
    'https://fcm.googleapis.com@attacker.example/push',
    'https://fcm.googleapis.com:8443/push',
    'http://fcm.googleapis.com/push'
  ] LOOP
    BEGIN
      INSERT INTO public.push_subscriptions (user_id, endpoint, p256dh, auth)
      VALUES (owner_uuid, bad_endpoint, repeat('B', 87), repeat('A', 22));
      RAISE EXCEPTION 'Unsafe push endpoint was accepted';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
  END LOOP;

  BEGIN
    INSERT INTO public.push_subscriptions (user_id, endpoint, p256dh, auth)
    VALUES (owner_uuid, 'https://web.push.apple.com/bad-key-' || owner_uuid::text, 'invalid', repeat('A', 22));
    RAISE EXCEPTION 'Malformed subscription key was accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  FOR device IN 1..10 LOOP
    INSERT INTO public.push_subscriptions (user_id, endpoint, p256dh, auth)
    VALUES (owner_uuid, 'https://fcm.googleapis.com/fcm/send/' || owner_uuid::text || ':APA91b' || '/' || device, repeat('B', 87), repeat('A', 22));
  END LOOP;

  -- Browser re-registration uses UPSERT; refreshing an existing device at
  -- the cap must work even though BEFORE INSERT precedes conflict handling.
  INSERT INTO public.push_subscriptions (user_id, endpoint, p256dh, auth)
  VALUES (owner_uuid, 'https://fcm.googleapis.com/fcm/send/' || owner_uuid::text || ':APA91b' || '/1', repeat('B', 87), repeat('C', 22))
  ON CONFLICT (endpoint) DO UPDATE SET auth = EXCLUDED.auth;

  IF (SELECT count(*) FROM public.push_subscriptions WHERE user_id = owner_uuid) <> 10 THEN
    RAISE EXCEPTION 'Valid device registration failed';
  END IF;

  BEGIN
    INSERT INTO public.push_subscriptions (user_id, endpoint, p256dh, auth)
    VALUES (owner_uuid, 'https://fcm.googleapis.com/fcm/send/' || owner_uuid::text || ':APA91b' || '/11', repeat('B', 87), repeat('A', 22));
    RAISE EXCEPTION 'Subscription cap was bypassed';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  UPDATE public.categories SET name = 'Unauthorized change' WHERE user_id = other_uuid;
  IF FOUND THEN RAISE EXCEPTION 'Cross-user finance update succeeded'; END IF;

  UPDATE storage.objects SET metadata = '{"audit":true}'::jsonb
    WHERE name = other_uuid::text || '/security-fixture.jpg';
  IF FOUND THEN RAISE EXCEPTION 'Cross-user receipt update succeeded'; END IF;

  -- The schedule trigger runs with the caller's rights, so both writes fail
  -- when a signed-in edit cannot execute the date helper.
  INSERT INTO public.recurring_expenses (
    user_id, amount, description, frequency, interval_count, start_date,
    active, type
  ) VALUES (
    owner_uuid, 10, 'Security fixture schedule', 'monthly', 1, CURRENT_DATE,
    true, 'expense'
  );
  UPDATE public.recurring_expenses SET start_date = CURRENT_DATE - 1
    WHERE user_id = owner_uuid AND description = 'Security fixture schedule';
END;
$$;

-- A password session for the same account sees none of it. Supabase accepts
-- auth.signUp({ email, password }) from the anon key even though the app never
-- calls it, so without this a stranger could pre-register an address.
-- The other fixture account is used because the owner is at the device cap,
-- whose trigger would fire before the policy under test.
RESET ROLE;
SELECT pg_temp.sign_in(other_id, 'password') FROM security_test_users;
SET LOCAL ROLE authenticated;

DO $$
DECLARE
  other_uuid UUID;
BEGIN
  SELECT other_id INTO other_uuid FROM security_test_users;

  IF EXISTS (SELECT 1 FROM public.categories) THEN
    RAISE EXCEPTION 'Password session read finance rows';
  END IF;

  IF EXISTS (SELECT 1 FROM storage.objects) THEN
    RAISE EXCEPTION 'Password session read receipts';
  END IF;

  IF EXISTS (SELECT 1 FROM public.push_subscriptions) THEN
    RAISE EXCEPTION 'Password session read push subscriptions';
  END IF;

  BEGIN
    INSERT INTO public.categories (user_id, name, type, color, icon)
    VALUES (other_uuid, 'Password fixture', 'expense', 'primary', 'Tag');
    RAISE EXCEPTION 'Password session wrote a finance row';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    INSERT INTO public.push_subscriptions (user_id, endpoint, p256dh, auth)
    VALUES (other_uuid, 'https://web.push.apple.com/password-' || other_uuid::text, repeat('B', 87), repeat('A', 22));
    RAISE EXCEPTION 'Password session registered a push device';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    INSERT INTO public.feedback_reports (kind, message, app_version)
    VALUES ('bug', 'Password fixture report', 'test');
    RAISE EXCEPTION 'Password session submitted feedback';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    INSERT INTO public.product_events (event_name, app_version)
    VALUES ('app_opened', 'test');
    RAISE EXCEPTION 'Password session logged a product event';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  IF public.consume_checkout_attempt() IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'Password session started a checkout';
  END IF;
END;
$$;

-- Household sharing is gone. A signed-in person reaches their own financial
-- space and nothing else, so a second account cannot read or write the first.
RESET ROLE;
SELECT pg_temp.sign_in(other_id, 'otp') FROM security_test_users;
SET LOCAL ROLE authenticated;

DO $$
DECLARE
  owner_uuid UUID;
  other_uuid UUID;
BEGIN
  SELECT owner_id, other_id INTO owner_uuid, other_uuid FROM security_test_users;

  IF EXISTS (SELECT 1 FROM public.categories WHERE user_id = owner_uuid) THEN
    RAISE EXCEPTION 'A second account read another account''s finance rows';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.categories WHERE user_id = other_uuid) THEN
    RAISE EXCEPTION 'An account could not read its own finance rows';
  END IF;

  IF (SELECT array_agg(space_id) FROM private.accessible_financial_space_ids() AS space_id)
     IS DISTINCT FROM ARRAY[other_uuid] THEN
    RAISE EXCEPTION 'The financial space reached more than the caller''s own';
  END IF;

  IF private.can_access_financial_space(owner_uuid) THEN
    RAISE EXCEPTION 'A second account was granted another account''s space';
  END IF;

  BEGIN
    INSERT INTO public.expenses (user_id, amount, description, date)
    VALUES (owner_uuid, 1, 'Cross-account fixture', CURRENT_DATE);
    RAISE EXCEPTION 'A second account wrote into another account''s space';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  INSERT INTO public.expenses (user_id, amount, description, date)
  VALUES (other_uuid, 1, 'Own space fixture', CURRENT_DATE);

  IF to_regclass('public.household_shares') IS NOT NULL
     OR to_regprocedure('public.accept_household_invite(uuid)') IS NOT NULL
     OR to_regprocedure('public.create_household_invite(text)') IS NOT NULL THEN
    RAISE EXCEPTION 'Household sharing was not removed';
  END IF;

  IF to_regprocedure('public.process_recurring_expenses(uuid,date)') IS NOT NULL
     OR to_regprocedure('public.get_upcoming_recurring_expenses(uuid,integer)') IS NOT NULL
     OR to_regprocedure('public.get_weekly_recap_push_users(date)') IS NOT NULL
     OR to_regprocedure('private.prevent_expense_creator_change()') IS NOT NULL
     OR EXISTS (
       SELECT 1 FROM pg_catalog.pg_attribute AS col
       WHERE NOT col.attisdropped AND col.attnum > 0
         AND (col.attrelid, col.attname) IN (
           ('public.expenses'::regclass, 'debt_id'),
           ('public.expenses'::regclass, 'goal_id'),
           ('public.expenses'::regclass, 'financial_connection_id'),
           ('public.expenses'::regclass, 'external_transaction_id'),
           ('public.expenses'::regclass, 'savings_allocation_amount'),
           ('public.expenses'::regclass, 'created_by'),
           ('public.recurring_suggestion_dismissals'::regclass, 'dismissed_by'),
           ('public.user_budgets'::regclass, 'daily_reminder_hour'),
           ('public.user_budgets'::regclass, 'notification_preferences')
         )
     ) THEN
    RAISE EXCEPTION 'A removed feature object came back';
  END IF;
END;
$$;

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

-- An imported bill takes the place of the row its schedule generated, so it
-- counts once. Only the owner of the space can ask for it.
RESET ROLE;
SELECT pg_temp.sign_in(owner_id, 'otp') FROM security_test_users;
SET LOCAL ROLE authenticated;

DO $$
DECLARE
  owner_uuid UUID;
  schedule UUID;
  generated UUID;
  imported UUID;
BEGIN
  SELECT owner_id INTO owner_uuid FROM security_test_users;

  INSERT INTO public.recurring_expenses (
    user_id, amount, description, frequency, interval_count, start_date,
    active, type
  ) VALUES (
    owner_uuid, 42, 'Import link fixture', 'monthly', 1, CURRENT_DATE,
    true, 'expense'
  ) RETURNING id INTO schedule;
  SELECT id INTO generated
  FROM public.expenses WHERE recurring_expense_id = schedule;
  IF generated IS NULL THEN
    RAISE EXCEPTION 'The schedule generated no row to link';
  END IF;

  INSERT INTO public.expenses (user_id, amount, description, date)
  VALUES (owner_uuid, 42, 'IMPORT LINK FIXTURE', CURRENT_DATE)
  RETURNING id INTO imported;

  IF public.link_imported_recurring(owner_uuid, ARRAY[imported]) <> 1 THEN
    RAISE EXCEPTION 'An imported bill was not linked to its schedule';
  END IF;
  IF EXISTS (SELECT 1 FROM public.expenses WHERE id = generated) THEN
    RAISE EXCEPTION 'An imported bill is counted twice';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.expenses
    WHERE id = imported AND recurring_expense_id = schedule
  ) THEN
    RAISE EXCEPTION 'An imported bill does not name its schedule';
  END IF;
END;
$$;

RESET ROLE;
SELECT pg_temp.sign_in(other_id, 'otp') FROM security_test_users;
SET LOCAL ROLE authenticated;

DO $$
BEGIN
  BEGIN
    PERFORM public.link_imported_recurring(
      (SELECT owner_id FROM security_test_users), ARRAY[gen_random_uuid()]
    );
    RAISE EXCEPTION 'A second account linked rows in another account''s space';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$$;

-- Per-account ceilings on client-writable stores. Rows are backdated on the
-- way in to prove the window runs on server time, not on what the client sent.
RESET ROLE;
SELECT pg_temp.sign_in(owner_id, 'otp') FROM security_test_users;
SET LOCAL ROLE authenticated;

DO $$
BEGIN
  FOR attempt IN 1..5 LOOP
    INSERT INTO public.feedback_reports (kind, message, app_version, created_at)
    VALUES ('bug', 'Security fixture report', 'test', now() - INTERVAL '30 days');
  END LOOP;

  BEGIN
    INSERT INTO public.feedback_reports (kind, message, app_version)
    VALUES ('bug', 'Security fixture report', 'test');
    RAISE EXCEPTION 'Feedback ceiling was bypassed';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  FOR attempt IN 1..500 LOOP
    INSERT INTO public.product_events (event_name, app_version, occurred_at)
    VALUES ('app_opened', 'test', now() - INTERVAL '30 days');
  END LOOP;

  BEGIN
    INSERT INTO public.product_events (event_name, app_version)
    VALUES ('app_opened', 'test');
    RAISE EXCEPTION 'Product event ceiling was bypassed';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
END;
$$;

RESET ROLE;
INSERT INTO storage.objects (bucket_id, name)
  SELECT 'receipts', owner_id::text || '/quota-' || n || '.webp'
  FROM security_test_users, generate_series(1, 1998) AS n;
INSERT INTO storage.objects (bucket_id, name, metadata)
  SELECT 'receipts', other_id::text || '/quota-large.webp',
         jsonb_build_object('size', 524288000)
  FROM security_test_users;
SELECT pg_temp.sign_in(owner_id, 'otp') FROM security_test_users;
SET LOCAL ROLE authenticated;

DO $$
DECLARE
  owner_uuid UUID;
BEGIN
  SELECT owner_id INTO owner_uuid FROM security_test_users;

  -- 1,999 objects (the fixture plus 1,998): one more fits, the next does not.
  INSERT INTO storage.objects (bucket_id, name)
  VALUES ('receipts', owner_uuid::text || '/quota-last.webp');

  BEGIN
    INSERT INTO storage.objects (bucket_id, name)
    VALUES ('receipts', owner_uuid::text || '/quota-over.webp');
    RAISE EXCEPTION 'Receipt object ceiling was bypassed';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$$;

RESET ROLE;
SELECT pg_temp.sign_in(other_id, 'otp') FROM security_test_users;
SET LOCAL ROLE authenticated;

DO $$
BEGIN
  BEGIN
    INSERT INTO storage.objects (bucket_id, name)
    VALUES ('receipts', (SELECT other_id FROM security_test_users)::text || '/quota-over.webp');
    RAISE EXCEPTION 'Receipt byte ceiling was bypassed';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$$;

-- Billing mirror: only the webhook's service role writes it, and a stale event
-- about a second subscription cannot knock the live one out of the row.
DO $$
BEGIN
  BEGIN
    PERFORM public.apply_subscription_event(
      (SELECT other_id FROM security_test_users), 'sub_forged', 'cus_forged',
      'price_forged', 'active', false, NULL, NULL, NULL, true, now()
    );
    RAISE EXCEPTION 'A client wrote its own subscription';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  -- The push worker's secret check answers the service role alone.
  BEGIN
    PERFORM public.push_cron_secret_matches('security-fixture-guess');
    RAISE EXCEPTION 'A client probed the push cron secret';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$$;

RESET ROLE;
SET LOCAL ROLE service_role;

DO $$
DECLARE
  other_uuid UUID;
  row_subscription TEXT;
  row_status TEXT;
BEGIN
  SELECT other_id INTO other_uuid FROM security_test_users;

  PERFORM public.apply_subscription_event(
    other_uuid, 'sub_old_fixture', 'cus_fixture', 'price_fixture', 'unpaid',
    false, NULL, NULL, NULL, true, now() - INTERVAL '3 hours'
  );
  PERFORM public.apply_subscription_event(
    other_uuid, 'sub_new_fixture', 'cus_fixture', 'price_fixture', 'active',
    false, NULL, NULL, NULL, true, now() - INTERVAL '2 hours'
  );
  PERFORM public.apply_subscription_event(
    other_uuid, 'sub_old_fixture', 'cus_fixture', 'price_fixture', 'canceled',
    false, NULL, NULL, NULL, true, now() - INTERVAL '1 hour'
  );

  SELECT stripe_subscription_id, status INTO row_subscription, row_status
  FROM public.subscriptions WHERE user_id = other_uuid;
  IF row_subscription <> 'sub_new_fixture' OR row_status <> 'active' THEN
    RAISE EXCEPTION 'A second subscription''s cancellation downgraded the live one';
  END IF;

  PERFORM public.apply_subscription_event(
    other_uuid, 'sub_new_fixture', 'cus_fixture', 'price_fixture', 'active',
    false, NULL, NULL, NULL, true, now() - INTERVAL '90 minutes'
  );
  PERFORM public.apply_subscription_event(
    other_uuid, 'sub_new_fixture', 'cus_fixture', 'price_fixture', 'canceled',
    false, NULL, NULL, NULL, true, now()
  );
  PERFORM public.apply_subscription_event(
    other_uuid, 'sub_new_fixture', 'cus_fixture', 'price_fixture', 'active',
    false, NULL, NULL, NULL, true, now() - INTERVAL '30 minutes'
  );

  SELECT status INTO row_status
  FROM public.subscriptions WHERE user_id = other_uuid;
  IF row_status <> 'canceled' THEN
    RAISE EXCEPTION 'An older event re-granted a canceled subscription';
  END IF;

  PERFORM public.apply_subscription_event(
    other_uuid, 'sub_next_fixture', 'cus_fixture', 'price_fixture', 'incomplete',
    false, NULL, NULL, NULL, true, now() + INTERVAL '1 minute'
  );

  SELECT stripe_subscription_id INTO row_subscription
  FROM public.subscriptions WHERE user_id = other_uuid;
  IF row_subscription <> 'sub_next_fixture' THEN
    RAISE EXCEPTION 'A new subscription could not replace an ended one';
  END IF;

  IF public.push_cron_secret_matches('security-fixture-guess')
     OR public.push_cron_secret_matches('')
     OR COALESCE(public.push_cron_secret_matches(NULL), true) THEN
    RAISE EXCEPTION 'The push cron secret check accepted a wrong token';
  END IF;
END;
$$;

-- The budget alert counts what the budget ring counts: plain spending and
-- excluded savings, never another excluded row.
RESET ROLE;

DO $$
DECLARE
  budget_uuid UUID := gen_random_uuid();
  savings_category UUID;
BEGIN
  INSERT INTO auth.users (id, email)
  VALUES (budget_uuid, budget_uuid::text || '@example.invalid');
  PERFORM pg_temp.sign_in(budget_uuid, 'otp');

  INSERT INTO public.user_budgets (user_id, monthly_amount)
  VALUES (budget_uuid, 100);
  INSERT INTO public.push_subscriptions (user_id, endpoint, p256dh, auth)
  VALUES (budget_uuid, 'https://web.push.apple.com/' || budget_uuid::text, repeat('B', 87), repeat('A', 22));
  INSERT INTO public.categories (user_id, name, type, color, icon, kind)
  VALUES (budget_uuid, 'Savings fixture', 'expense', 'primary', 'Tag', 'savings')
  RETURNING id INTO savings_category;

  INSERT INTO public.expenses (user_id, amount, description, date, is_excluded, category_id)
  VALUES
    (budget_uuid, 60, 'Budget fixture spending', CURRENT_DATE, false, NULL),
    (budget_uuid, 500, 'Budget fixture excluded', CURRENT_DATE, true, NULL),
    (budget_uuid, 50, 'Budget fixture savings', CURRENT_DATE, true, savings_category);

  IF (
    SELECT crossed.current_total
    FROM public.get_users_crossed_budget(CURRENT_DATE, CURRENT_DATE - 1) AS crossed
    WHERE crossed.user_id = budget_uuid
  ) IS DISTINCT FROM 110 THEN
    RAISE EXCEPTION 'The budget alert total does not match the budget ring';
  END IF;
END;
$$;

-- The value pg_cron sends is the one the worker accepts. Run as the
-- administrator because only it reads Vault; a project without the secret
-- yet has no job sending it either.
RESET ROLE;

DO $$
DECLARE
  cron_secret TEXT;
BEGIN
  SELECT decrypted_secret INTO cron_secret
  FROM vault.decrypted_secrets
  WHERE name = 'send_push_notifications_cron_secret';

  IF cron_secret IS NOT NULL
     AND NOT public.push_cron_secret_matches(cron_secret) THEN
    RAISE EXCEPTION 'The push worker would refuse the secret pg_cron sends';
  END IF;
END;
$$;

-- Catalog invariants: every public table has row level security, and the
-- anon key can execute no function of ours in public.
RESET ROLE;

DO $$
DECLARE
  unprotected TEXT;
  anon_callable TEXT;
  violations TEXT;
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

  SELECT string_agg(t.name || ' ' || p.privilege, ', ') INTO violations
  FROM unnest(ARRAY['public.feedback_reports', 'public.product_events']) AS t(name),
       unnest(ARRAY['UPDATE', 'DELETE', 'TRUNCATE']) AS p(privilege)
  WHERE has_table_privilege('authenticated', t.name, p.privilege);

  IF violations IS NOT NULL THEN
    RAISE EXCEPTION 'An append-only log can be changed by a client: %', violations;
  END IF;

  SELECT string_agg(c.relname || ' ' || p.privilege, ', ') INTO violations
  FROM pg_catalog.pg_class AS c
  JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace,
       unnest(ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE']) AS p(privilege)
  WHERE n.nspname = 'public'
    AND c.relkind IN ('r', 'p')
    AND has_table_privilege('anon', c.oid, p.privilege);

  IF violations IS NOT NULL THEN
    RAISE EXCEPTION 'Tables the anon key can reach: %', violations;
  END IF;

  SELECT string_agg(p.oid::regprocedure::text, ', ') INTO violations
  FROM pg_catalog.pg_proc AS p
  JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
  WHERE n.nspname IN ('public', 'private')
    AND (p.prorettype = 'trigger'::regtype OR p.proname LIKE 'get\_users\_%')
    AND has_function_privilege('authenticated', p.oid, 'EXECUTE');

  IF violations IS NOT NULL THEN
    RAISE EXCEPTION 'Internal functions a signed-in client can execute: %', violations;
  END IF;
END;
$$;

ROLLBACK;
SELECT 'Security boundary checks passed; all fixtures rolled back' AS result;
