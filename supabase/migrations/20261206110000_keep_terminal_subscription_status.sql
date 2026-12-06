-- In Stripe, canceled and incomplete_expired are final for a subscription.
-- Events are delivered unordered and their timestamps have one-second
-- resolution, so an older active event can tie with a canceled one and, being
-- applied in arrival order, bring Pro back without a payment.
--
-- Rule: once the row holds a final status for a subscription id, no event about
-- that same subscription id can move it out of that status. A different
-- subscription still takes over by the rules from the earlier guard.
--
-- Signature, grants and the existing time ordering are unchanged.

CREATE OR REPLACE FUNCTION public.apply_subscription_event(
  p_user_id UUID,
  p_stripe_subscription_id TEXT,
  p_stripe_customer_id TEXT,
  p_stripe_price_id TEXT,
  p_status TEXT,
  p_cancel_at_period_end BOOLEAN,
  p_trial_ends_at TIMESTAMPTZ,
  p_renews_at TIMESTAMPTZ,
  p_ends_at TIMESTAMPTZ,
  p_livemode BOOLEAN,
  p_event_at TIMESTAMPTZ
)
RETURNS VOID
LANGUAGE sql
SET search_path = ''
AS $$
  INSERT INTO public.subscriptions AS current_row (
    user_id,
    stripe_subscription_id,
    stripe_customer_id,
    stripe_price_id,
    status,
    cancel_at_period_end,
    trial_ends_at,
    renews_at,
    ends_at,
    livemode,
    last_stripe_event_at
  ) VALUES (
    p_user_id,
    p_stripe_subscription_id,
    p_stripe_customer_id,
    p_stripe_price_id,
    p_status,
    p_cancel_at_period_end,
    p_trial_ends_at,
    p_renews_at,
    p_ends_at,
    p_livemode,
    p_event_at
  )
  ON CONFLICT (user_id) DO UPDATE SET
    stripe_subscription_id = EXCLUDED.stripe_subscription_id,
    stripe_customer_id     = EXCLUDED.stripe_customer_id,
    stripe_price_id        = EXCLUDED.stripe_price_id,
    status                 = EXCLUDED.status,
    cancel_at_period_end   = EXCLUDED.cancel_at_period_end,
    trial_ends_at          = EXCLUDED.trial_ends_at,
    renews_at              = EXCLUDED.renews_at,
    ends_at                = EXCLUDED.ends_at,
    livemode               = EXCLUDED.livemode,
    last_stripe_event_at   = EXCLUDED.last_stripe_event_at
  -- Equal timestamps must still apply: created + updated events for the same
  -- change routinely share a second. Only strictly older events are dropped.
  WHERE current_row.last_stripe_event_at <= EXCLUDED.last_stripe_event_at
    AND (
      current_row.stripe_subscription_id = EXCLUDED.stripe_subscription_id
      OR EXCLUDED.status IN ('trialing', 'active', 'past_due')
      OR current_row.status NOT IN (
        'trialing', 'active', 'past_due', 'unpaid', 'paused'
      )
    )
    AND NOT (
      current_row.stripe_subscription_id = EXCLUDED.stripe_subscription_id
      AND current_row.status IN ('canceled', 'incomplete_expired')
      AND EXCLUDED.status NOT IN ('canceled', 'incomplete_expired')
    );
$$;

REVOKE EXECUTE ON FUNCTION public.apply_subscription_event FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.apply_subscription_event FROM anon;
REVOKE EXECUTE ON FUNCTION public.apply_subscription_event FROM authenticated;
GRANT EXECUTE ON FUNCTION public.apply_subscription_event TO service_role;

-- Rollback: re-run apply_subscription_event from
-- 20260925120000_guard_second_subscription_events.sql.
