-- Records in the database why three Supabase advisor findings are left open.
-- Comments only, no behaviour changes, and the advisor keeps listing them.
--
-- public.tags(expenses) must not get a SET search_path clause. Postgres does
-- not inline a SQL function that has one, see
-- 20260909100100_restore_legacy_tags_embed_inlining.sql for the measurements.
COMMENT ON FUNCTION public.tags(public.expenses) IS
  'Legacy tags embed for old app bundles. No SET search_path on purpose, it would stop inlining. Safe without it: SECURITY INVOKER, and the body names public.tags in full.';

COMMENT ON TABLE public.checkout_attempts IS
  'Written only by consume_checkout_attempt(), a SECURITY DEFINER function. RLS is on with no policy on purpose, anon and authenticated hold no grants.';

COMMENT ON TABLE public.open_checkout_sessions IS
  'Used only by the stripe-checkout and delete-account functions, with the service role. RLS is on with no policy on purpose, anon and authenticated hold no grants.';

-- Rollback:
-- COMMENT ON FUNCTION public.tags(public.expenses) IS NULL;
-- COMMENT ON TABLE public.checkout_attempts IS NULL;
-- COMMENT ON TABLE public.open_checkout_sessions IS NULL;
