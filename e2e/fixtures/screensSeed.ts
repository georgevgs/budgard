import { E2E_USER_ID } from './test';

// Shared by the screens contact sheets so each one looks at the same data.
const CATEGORY_IDS = ['cat-groceries', 'cat-transport'];

export const seed = (data: Record<string, Record<string, unknown>[]>) => {
  data.expenses.push(
    ...Array.from({ length: 8 }, (_, index) => ({
      id: `seed-${index}`,
      user_id: E2E_USER_ID,
      amount: 12 + index * 7,
      description: `Sample expense ${index + 1}`,
      date: new Date(Date.now() - index * 86400000).toISOString().slice(0, 10),
      category_id: CATEGORY_IDS[index % 2],
      type: 'expense',
      created_at: new Date().toISOString(),
    })),
  );
  // Earlier months give the History card on a transaction and the category
  // budget fill something to show, and a charge above its plan shows the
  // recurring price change.
  data.expenses.push(
    purchase('seed-history-1', 'Weekly shop', 31.2, -40, 'cat-groceries', null),
    purchase('seed-history-2', 'Weekly shop', 27.8, -70, 'cat-groceries', null),
    purchase('seed-charge-1', 'Internet', 42.99, -25, 'cat-transport', 'rec-1'),
  );
  data.recurring_expenses.push(
    bill('rec-1', 'Internet', 39, 1, 'cat-transport'),
    bill('rec-2', 'Groceries box', 54.9, 3, 'cat-groceries'),
    bill('rec-3', 'Train pass', 29, 6, 'cat-transport'),
  );
  data.expense_templates.push(
    template('tpl-1', 'Flat white', 3.4, 'cat-groceries'),
    template('tpl-2', 'Bus ticket', 1.8, 'cat-transport'),
  );
  data.recurring_expenses.push({
    id: 'rec-income-1',
    user_id: E2E_USER_ID,
    type: 'income',
    description: 'Monthly salary',
    amount: 2400,
    frequency: 'monthly',
    start_date: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
    active: true,
    category_id: 'cat-salary',
    created_at: new Date().toISOString(),
  });
};

// `getRecurringExpenses` filters on `.eq('type', 'expense')`, so a seeded row
// without one is invisible to the app. The start date is a local calendar day,
// a UTC one lands on yesterday after midnight and moves the charge a month out.
const bill = (
  id: string,
  description: string,
  amount: number,
  daysAhead: number,
  categoryId: string,
) => ({
  id,
  user_id: E2E_USER_ID,
  type: 'expense',
  description,
  amount,
  frequency: 'monthly',
  start_date: localDay(daysAhead),
  active: true,
  category_id: categoryId,
  created_at: new Date().toISOString(),
});

const purchase = (
  id: string,
  description: string,
  amount: number,
  daysAhead: number,
  categoryId: string,
  recurringExpenseId: string | null,
) => ({
  id,
  user_id: E2E_USER_ID,
  type: 'expense',
  description,
  amount,
  date: localDay(daysAhead),
  category_id: categoryId,
  recurring_expense_id: recurringExpenseId,
  created_at: new Date().toISOString(),
});

const localDay = (daysAhead: number): string => {
  const date = new Date();
  date.setDate(date.getDate() + daysAhead);

  return [
    date.getFullYear().toString(),
    (date.getMonth() + 1).toString().padStart(2, '0'),
    date.getDate().toString().padStart(2, '0'),
  ].join('-');
};

const template = (
  id: string,
  description: string,
  amount: number,
  categoryId: string,
) => ({
  id,
  user_id: E2E_USER_ID,
  description,
  amount,
  category_id: categoryId,
  tag_id: null,
  original_currency: null,
  created_at: new Date().toISOString(),
});
