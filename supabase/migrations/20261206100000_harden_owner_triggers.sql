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
