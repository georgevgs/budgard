-- Links freshly imported rows to the recurring schedule they pay. The caller
-- names the rows it inserted, so nothing has to mark them first.
-- reconcile_recurring_imports stays until installed apps have moved on.

CREATE FUNCTION public.link_imported_recurring(
  p_owner_id UUID,
  p_expense_ids UUID[]
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  candidate RECORD;
  deleted_count INTEGER;
  linked_count INTEGER := 0;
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
      AND lower(trim(regexp_replace(generated.description, '\s+', ' ', 'g')))
        = lower(trim(regexp_replace(imported.description, '\s+', ' ', 'g')))
      AND abs(generated.date - imported.date) <= 3
    WHERE imported.user_id = p_owner_id
      AND imported.id = ANY (p_expense_ids)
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
    linked_count := linked_count + 1;
  END LOOP;

  RETURN linked_count;
END;
$$;

REVOKE ALL ON FUNCTION public.link_imported_recurring(UUID, UUID[])
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.link_imported_recurring(UUID, UUID[])
  TO authenticated, service_role;
