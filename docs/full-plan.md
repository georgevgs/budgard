# The full plan

An optional budgeting system on top of the simple monthly budget. This file is
the audit it started from, the phases it was built in and the rules its figures
follow. `src/constants/budgetPlan.ts` is the only place those rules are coded.

## What existed and what was added

| Need                     | Already there                         | Added                                                      |
| ------------------------ | ------------------------------------- | ---------------------------------------------------------- |
| Several incomes, bonuses | Recurring incomes                     | One time schedules, confirmation (`expenses.confirmed_at`) |
| Bills                    | Recurring expenses, occurrence walker | Every N years (`interval_count`), the allocation that pays |
| Allocations              | Category budgets only                 | `plan_allocations` with five kinds                         |
| Accounts                 | Nothing                               | `payment_sources`, names only, no balances                 |
| Transfers                | `is_excluded` rows                    | `plan_fundings`, confirmed by hand on Payday               |
| Refunds                  | Negative rows tied to a charge        | They go back to the allocation that paid                   |
| Merchant memory          | Category suggestions                  | The allocation of the merchant's latest expense            |
| History                  | 12 months of rows                     | `plan_snapshots`, one per closed month                     |
| Export                   | CSV and JSON                          | PDF of one month, drawn on the device                      |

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

| Screen | Question                        | Leads with                          |
| ------ | ------------------------------- | ----------------------------------- |
| Plan   | What is mine to spend, and why? | Income − bills − savings = to spend |
| Payday | What do I move now?             | What is left to move                |
| Today  | What can I spend?               | Left this week or month             |
| Trends | How did the plan go?            | Actual against planned              |

The plan is one subtraction: **income − bills − savings = to spend**. Money without a
job is spending money, nobody has to give every euro one.

- Whoever never had a plan sees the setup at the top of Plan. A plan that was switched
  off waits at the bottom, one tap brings it back.
- The setup at `/plan/start` asks for the sum a line at a time: what comes in, which
  bills, how much to save. It ends on the same `MonthSum` Plan opens with, so doing
  it is the explanation. There is no tour. Known answers are filled in.
- The plan is not written before "Use this plan", and the Pro gate sits on that
  button. A bill or an income added on the way is saved at once as a recurring item.
- `/plan/review`, from Plan settings, asks the same three questions about a plan that
  exists (`utils/planReview.ts`). Bills the plan does not hold yet join it, each saving
  has its own amount, limits and history stay. Nothing of the plan is written before
  "Save plan". Existing rows are updated and never upserted, the Pro trigger would refuse
  an upsert once Pro has ended.
- The setup and Plan read the same engine (`utils/planPreview.ts`), so they show the
  same figures. An unknown income is asked for and saved as a schedule.
- Every line of the sum can be tapped to change it.
- Taking off more than the income is allowed and said in words, with the savings to
  lower.
- Plan shows bills (with money saved up for them), savings (with investments) and
  limits. A limit is optional, sits inside what there is to spend and lowers nothing.
- Transfers and an income to confirm are one plain row that opens Payday, never the
  main button. `nextStepFor` in `utils/planGroups.ts` picks it.
- A row opens one amount, with what it leaves to spend while it changes. Name, account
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
  then its category. Otherwise it is
  spending without a limit.
- **What counts**: rows the simple budget counts. Excluded rows and incomes never
  reach an allocation. A refund is negative and gives its amount back.
- **Income**: a row logged by hand is received. A row a schedule wrote is
  expected until it is confirmed.
- **To spend** = received + expected income - planned bills and savings. An expected
  income counts from the first of the month. A month without any income has nothing to
  take from, the sum of the limits stands in on Today and Plan asks for the income.
- **Bills and limits** (`fixed`, `flexible`) reset every month. A weekly amount counts once for each
  Monday in the month, and its week belongs to the month of that Monday.
- **Reserve, investment and goal** carry over: opening + fundings - spent, from
  `starts_on`.
- **Safe to spend** = to spend, less every expense that no bill or saving pays, less
  new shortfalls. A shortfall is an overspent bill, or a reserve bill its balance and
  this month's contribution do not cover. It is charged once.
- **Per week**: what the month had left when the week began, shared by days. A week
  the month cuts short gets a share for its days in the month only.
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
  counts as spending without a limit.
- A part of a split keeps a hand picked allocation only while it keeps the
  category.
- The simple budget alerts, in the app and by push, stay silent while the plan is
  on.
- The migration has to be live before the frontend. Boot reads `budget_plans`.
