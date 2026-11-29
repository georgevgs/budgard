# Household sharing

Status: **removed** on 2026-11-29.

Household sharing let one Pro owner share their financial space with one
partner. The app screens, the `household_shares` table and the invite RPCs
(`create_household_invite`, `accept_household_invite`,
`revoke_household_share`, `leave_household_share`) are gone, dropped by
`supabase/migrations/20261129100000_drop_removed_features.sql`.

`private.can_access_financial_space()` stays the one RLS predicate for every
finance table and the receipts bucket. It asks
`private.accessible_financial_space_ids()`, which now returns only the caller's
own id, and nothing at all for a password or anonymous session. A signed-in
person reaches their own space and no other.

`expenses.created_by` and `recurring_suggestion_dismissals.dismissed_by` were
dropped by `20261129200000_drop_dead_objects.sql`, the owner is always the
actor.

The history is in `20260831151127_add_secure_household_spaces.sql` and
`20261112110000_hoist_financial_space_policy_check.sql`. Read the
financial-space and password-session notes in `CLAUDE.md` before changing the
predicate.
