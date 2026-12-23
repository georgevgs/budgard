# Full plan redesign

Superseded on 2026-12-23: "free to plan" is gone, what bills and savings leave is there to spend. The
screens as they are now stand in `docs/full-plan.md`.

Status: proposed on 2026-12-22. All five steps are built. It changes the screens of the full plan, not
its rules. The rules stay in `docs/full-plan.md`, the tables stay as they are, and no migration is needed.

## What is wrong today

Measured on the e2e build, Pixel 7 size.

| #   | Finding                                                                                                   | Evidence                                                                                                        |
| --- | --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| 1   | Plan does five jobs on one page: status, payday, editing, forecast, settings                              | 2.6 screens tall for six allocations                                                                            |
| 2   | Five kinds make five headings, most over a single row                                                     | "Bills", "Saving up for bills" and "Savings" sit side by side                                                   |
| 3   | The large figure of a row is what was planned, what is left is 12px grey                                  | `AllocationRow`                                                                                                 |
| 4   | A full bar is bad for spending and good for savings, in the same ink                                      | `shareOf` in `AllocationRow`                                                                                    |
| 5   | A row says "Needs 64€ a month" and offers no way to do it                                                 | `describeTarget`                                                                                                |
| 6   | Changing one amount opens the whole form                                                                  | 926px to 1124px of fields in a 604px sheet                                                                      |
| 7   | Payday asks for ticks that change nothing                                                                 | `funded` is only read for money that carries over, spending and bills ignore it in the engine and in the report |
| 8   | "Left to move" counts money that never leaves the main account                                            | `listTransfers` takes every allocation                                                                          |
| 9   | Starting writes at once, with no preview, and leaves the page scrolled to the bottom                      | Scroll position 746px after the tap                                                                             |
| 10  | The starter plan is sized from the simple budget, not the income, so it opens on a large "Left to assign" | `monthlyBudget ?? expectedIncome` in `FullPlanSetup`                                                            |
| 11  | "Safe to spend per" is a setting of Today, shown as a section of Plan with no figure                      | `FullPlan`                                                                                                      |

### Why it feels slow

Drawing is not the problem. A sheet closes 13 to 25ms after Cancel and a tab switch is instant. The screen waits for
the server.

| Action                                | Today                                    | Cause                                                      |
| ------------------------------------- | ---------------------------------------- | ---------------------------------------------------------- |
| Save an amount, 150ms network         | Sheet starts to close after 172 to 186ms | `handleAllocationSave` has no optimistic pass              |
| Save an amount, 400ms network         | 436ms                                    | Same                                                       |
| Add with a new account and a category | 3 requests one after the other           | Account, then allocation, then links                       |
| Start a plan                          | 5 round trips one after the other        | Allocations, links, plan, then a full refetch in two steps |
| Open the app with a plan              | 1 extra round trip before Today is fresh | `getPlanBooksOrNull` reads the plan, then its four tables  |

## The idea

Plan answers one question, **where does this month's money go**, and shows one next step.

- **One card leads.** The whole income as one bar: bills, spending, savings, and in orange the part still free. Under
  it one action, picked in this order: over the income, salary to sort, money still free, nothing.
- **Three groups, not five.** Spending, Bills, Savings. The five kinds stay in the database. A bill saved up for sits
  in Bills, an investment sits in Savings.
- **A long bar is always good.** Spending bars drain, savings bars fill.
- **A row leads with the live figure**, "323,50€ left", and a row that is behind carries its fix, "Set to 64€ a month".
- **Tap a row to change one number.** The sheet shows what stays free while it changes. Name, account and links sit
  one step further.
- **Add from the group.** The + of a group already knows the type. It offers categories and bills the plan does not
  cover, with their three month average.
- **Payday is one tick per bank transfer.** What stays in the main account is one line, not a list of ticks.
- **Starting is a preview.** It is made from the income and nothing is written before "Use this plan". A free account
  sees the preview, the Pro gate sits on that button.
- **Settings move behind the header button**: week or month, recurring items, the simple budget.

### Left out

- Dragging to reorder, templates, advice and charts on Plan. Trends already compares planned with actual.
- The four row "Coming up" with its toggle. Three plain rows, "See all" opens the full timeline.

### What other apps do

- YNAB puts Ready to Assign at the top of its plan and lets the user preview an automatic assignment first.
  [Plan header](https://support.ynab.com/en_us/the-plan-header-BkmiuJ_C9.md),
  [Auto-Assign](https://support.ynab.com/en_us/auto-assign-a-guide-r1gBNbBJo)
- Monarch groups money as fixed, non-monthly and flexible, so there is one number to watch.
  [Flex budgeting](https://www.monarch.com/blog/flex-budgeting-simplify-your-spending-with-just-one-number)
- Monzo sorts a salary when it arrives, with plus and minus on each amount, and the rest stays to spend.
  [Salary Sorter](https://monzo.com/help/budgeting-overdrafts-savings/web-salary-sorter)

## Steps

Each step ships alone. Step 1 fixes the speed on the current screens.

### 1. Stop waiting for the server (built)

- `useAllocationOps`: an optimistic pass for save and archive, with rollback, through `useMutationRunner`. The id is
  already made on the device, a new account needs one too. The sheet closes on tap.
- A failed save rolls back and its toast retries, so a retry must not add the account twice.
- `usePlanOps.handlePlanStart`: show the starter plan at once from the rows the app already built, drop the refetch.
  Keep the order of the writes, the plan row stays last so a half finished start is never live.
- `planApi.getPlanBooksOrNull`: when the cached snapshot already holds a plan, read the five tables together. An
  account without a plan keeps its single small query.
- Check: a test that holds the request open and expects the sheet closed and the row updated, and one that fails it
  and expects the old amount back.

### 2. The Plan screen (built)

- New `utils/planGroups.ts`: kind to group, totals per group, and the one next step.
- `UnallocatedCard` becomes the income card. `AllocationGroups` draws three groups. `AllocationRow` leads with the
  live figure and takes the fix.
- "1 of 4 paid" comes from the occurrence walker in `constants/recurring.ts`, no second one.
- `PlanTimeline` takes the short form when the plan is on. The simple budget keeps its screen as it is.
- Whole amounts drop their cents inside the plan (`usePlanFormat`).

### 3. The amount sheet and adding (built)

- One `PlanSheet` holds all three views, a step further swaps its content and never opens a second sheet.
- New `AmountForm`: one amount, typed or stepped, the bar, and one suggestion (average, bill share or needed amount).
- `AllocationForm` (was `AllocationDialog`) holds the details, and offers only the types of its group.
- New `AddPicker`: suggestions from uncovered categories (`getRecentCategoryAverages`), unlinked bills and an
  emergency fund. A row with an amount is added in one tap, a row without one opens the details.

### 4. Payday (built)

- `listTransfers` keeps rows with an account, and rows that carry over. The rest is "Stays in your main account".
  Built with step 2, the salary step could never clear without it.
- One tick writes the fundings of every row in its transfer. `handleUnfund` takes a list to undo it.
- A row added after payday shows up as a new transfer.
- A scheduled income stays on this screen to confirm, above the transfers. One logged by hand is already in.

### 5. Starting (built)

- A preview route with the income first and spending from the three month averages.
- With no income known it asks for that one amount.
- After "Use this plan" the page opens at the top.
- The preview shows one total per group. Changing an amount starts on Plan, after the plan is used.

### Every step

- English and Greek strings, `e2e/screens-large-text.spec.ts` at 23px and 28px, dark and high contrast.
- `docs/full-plan.md` follows the screens in the same change.

## Open questions

- Fundings already ticked on spending and bills change no figure, so they can stay in the table. No clean up planned.
