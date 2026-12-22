# The full plan

An optional budgeting system on top of the simple monthly budget. This file is
the audit it started from, the phases it was built in and the rules its figures
follow. `src/constants/budgetPlan.ts` is the only place those rules are coded.

## What existed and what was added

| Need | Already there | Added |
| --- | --- | --- |
| Several incomes, bonuses | Recurring incomes | One time schedules, confirmation (`expenses.confirmed_at`) |
| Bills | Recurring expenses, occurrence walker | Every N years (`interval_count`), the allocation that pays |
| Allocations | Category budgets only | `plan_allocations` with five kinds |
| Accounts | Nothing | `payment_sources`, names only, no balances |
| Transfers | `is_excluded` rows | `plan_fundings`, confirmed by hand on Payday |
| Refunds | Negative rows tied to a charge | They go back to the allocation that paid |
| Merchant memory | Category suggestions | The allocation of the merchant's latest expense |
| History | 12 months of rows | `plan_snapshots`, one per closed month |
| Export | CSV and JSON | PDF of one month, drawn on the device |

No `budget_plans` row, or `is_enabled = false`, means the simple budget, which
works exactly as before. Switching back keeps the plan. Starting a plan is a Pro
feature, enforced on insert only, so a lapsed subscription keeps its plan.

## Phases

1. Tables, policies, engine, snapshots.
2. Plan screen, allocation sheet, starter plan.
3. Payday.
4. Today, expense and recurring forms, merchant memory, refunds and splits.
5. Trends report and PDF.

## UX

| Screen | Question | Leads with |
| --- | --- | --- |
| Plan | Where does this month's money go? | What is free to plan |
| Payday | What do I move now? | What is left to move |
| Today | What can I spend? | Left this week or month |
| Trends | How did the plan go? | Actual against planned |

- The first plan is a preview at `/plan/start`, made from the income, the bills
  and the three month average. Without an average it takes the simple budget,
  then what is left. Nothing is written before "Use this plan", and the Pro gate
  sits on that button.
- The preview and Plan read the same engine (`utils/planPreview.ts`), so they
  show the same figures. An unknown income is asked for and saved as a schedule.
- Assigning more than the income is allowed and said in words.
- Plan shows the five kinds in three groups: spending, bills (with money saved up
  for them) and savings (with investments).
- One next step leads Plan, the first that applies: add an income, lower an
  amount, sort the salary, plan what is free. `utils/planGroups.ts` picks it.
- A row opens one amount, with what stays free while it changes. Name, account
  and links sit one step further.
- The + of a group offers what the plan does not cover yet. A pick with an
  amount is added at once and linked to its category or bill.
- A yearly bill is suggested at what its remaining months need, not a twelfth.
- A longer bar is always better, spending drains and savings fill.
- Payday lists money that has an account of its own or is put aside. The rest
  stays in the main account and needs no tick.
- Payday is one tick per bank transfer, everything for the same account goes
  together. What is added after payday is a transfer of its own.
- Week or month, Payday, recurring items and the way back to the simple budget
  sit behind the button in the header of Plan.
- Left out on purpose: account balances, bank links, forecasts, returns on
  investments.
- Plan edits show at once and need a connection. A failed one is put back, its
  toast retries, and it is never queued.
- Payday ticks are sent one after the other (`dataOps/fundingQueue.ts`), so a
  quick tick and untick ends as the last tap left it.
  Expenses and incomes, a Payday income confirmation included, queue offline.

## Rules

Amounts in the plan tables are whole minor units of `budget_plans.currency`.
Transaction rows stay `NUMERIC`, installed clients still write them, and are
converted once per row.

- **Allocation of an expense**: its own choice, then the schedule that wrote it,
  then its category. Otherwise it is outside the plan.
- **What counts**: rows the simple budget counts. Excluded rows and incomes never
  reach an allocation. A refund is negative and gives its amount back.
- **Income**: a row logged by hand is received. A row a schedule wrote is
  expected until it is confirmed. Unallocated = received + expected - planned.
- **Fixed and flexible** reset every month. A weekly amount counts once for each
  Monday in the month, and its week belongs to the month of that Monday.
- **Reserve, investment and goal** carry over: opening + fundings - spent, from
  `starts_on`.
- **Safe to spend** = flexible money left, less spending outside the plan, less
  new shortfalls. A shortfall is an overspent bill, or a reserve bill its balance
  and this month's contribution do not cover. It is charged once.
- **Per week**: weekly amounts, plus monthly money left shared over the weeks
  left in the month.
- **Transfers** are fundings, never expenses, so moving money cannot be counted
  as spending it. There is one per allocation and month.
- **Snapshots** freeze the plan of a closed month. Its actual amounts follow late
  edits for as long as the device holds the rows, about 11 months. Older balances
  start from the last snapshot.

## Edge cases

- An income logged by hand is always received, only scheduled ones are ticked.
- Confirming an income before the job ran writes the row itself with its schedule
  and day. A unique constraint stops the job adding a second one.
- Removing an allocation archives it. Old months keep it, new spending on it
  counts as outside the plan.
- A part of a split keeps a hand picked allocation only while it keeps the
  category.
- The simple budget alerts, in the app and by push, stay silent while the plan is
  on.
- The migration has to be live before the frontend. Boot reads `budget_plans`.
