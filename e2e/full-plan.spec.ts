import { PRO_SUBSCRIPTION, seedPlan } from './fixtures/planSeed';
import { seed } from './fixtures/screensSeed';
import { expect, test } from './fixtures/test';

const SHOTS = 'test-results/full-plan';

const findRow = (
  rows: Record<string, unknown>[],
  key: string,
  value: string,
): Record<string, unknown> => {
  const match = rows.find((row) => value === row[key]);
  if (undefined === match) {
    throw new Error(`No row with ${key} ${value}`);
  } else {
    return match;
  }
};

test('starts a plan from the bills already there and can go back', async ({
  app,
  data,
}) => {
  seed(data);
  data.subscriptions.push(PRO_SUBSCRIPTION);
  await app.goto('/plan');
  await app.getByRole('button', { name: /Plan your whole income/ }).click();

  await expect(app.getByRole('button', { name: /Everyday/ })).toBeVisible();
  await expect(app.getByRole('button', { name: /Monthly bills/ })).toBeVisible();
  expect(data.budget_plans).toHaveLength(1);
  expect(findRow(data.recurring_expenses, 'id', 'rec-1').allocation_id).toBeTruthy();

  await app.getByRole('button', { name: /Use the simple budget/ }).click();
  await expect(
    app.getByRole('button', { name: /Plan your whole income/ }),
  ).toBeVisible();
  expect(data.plan_allocations.length).toBeGreaterThan(1);
});

test('a free account is asked to upgrade, nothing is written', async ({
  app,
  data,
}) => {
  await app.goto('/plan');
  await app.getByRole('button', { name: /Plan your whole income/ }).click();

  await expect(app.getByText(/full plan is a Pro feature/)).toBeVisible();
  expect(data.plan_allocations).toHaveLength(0);
});

test('adds an allocation with a new account and the bills it pays', async ({
  app,
  data,
}) => {
  seed(data);
  seedPlan(data, 'monthly');
  await app.goto('/plan');
  await app.getByRole('button', { name: 'Add to plan' }).click();
  const sheet = app.getByRole('dialog');
  await sheet.getByRole('button', { name: 'Saving up for bills' }).click();
  await sheet.getByLabel('Name', { exact: true }).fill('Insurance');
  // The sheet centres a focused field once the keyboard would be open.
  await app.waitForTimeout(900);
  await sheet.getByRole('button', { name: 'Car insurance' }).click();
  await sheet.getByRole('button', { name: /Set to .* a month/ }).click();
  await sheet.getByRole('combobox').click();
  await app.getByRole('option', { name: 'New account' }).click();
  await sheet.getByLabel('Account name').fill('Bills pot');
  await app.screenshot({ path: `${SHOTS}/allocation-form.png` });
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();

  await expect(app.getByRole('button', { name: /^Insurance/ })).toBeVisible();
  const saved = findRow(data.plan_allocations, 'name', 'Insurance');
  expect(saved.amount_minor).toBe(4000);
  expect(saved.payment_source_id).toBe(
    findRow(data.payment_sources, 'name', 'Bills pot').id,
  );
  expect(findRow(data.recurring_expenses, 'id', 'rec-car').allocation_id).toBe(
    saved.id,
  );
});

test('payday marks transfers once and never writes an expense', async ({
  app,
  data,
}) => {
  seed(data);
  seedPlan(data, 'monthly');
  const before = data.expenses.length;
  await app.goto('/plan/payday');
  const car = app.getByRole('checkbox', { name: /Car insurance/ });
  await car.click();
  await expect(car).toBeChecked();
  await car.click();
  await expect(car).not.toBeChecked();
  await app.getByRole('button', { name: 'Mark all as moved' }).click();
  await expect(app.getByRole('button', { name: 'Mark all as moved' })).toHaveCount(0);

  const keys = data.plan_fundings.map(
    (row) => `${row.allocation_id as string}|${row.month as string}`,
  );
  expect(new Set(keys).size).toBe(keys.length);
  expect(data.expenses).toHaveLength(before);
});

test('confirms a salary once and can take it back', async ({ app, data }) => {
  seed(data);
  seedPlan(data, 'monthly');
  // Yesterday or today, so the occurrence falls inside this month all year.
  const salary = findRow(data.recurring_expenses, 'id', 'rec-income-1');
  const now = new Date();
  salary.start_date = `${now.getFullYear()}-${(now.getMonth() + 1).toString().padStart(2, '0')}-${now.getDate().toString().padStart(2, '0')}`;
  const rowsOfSalary = () =>
    data.expenses.filter((row) => 'rec-income-1' === row.recurring_expense_id);
  await app.goto('/plan/payday');
  await expect(app.getByRole('checkbox', { name: /August salary/ })).toBeDisabled();
  const box = app.getByRole('checkbox', { name: /Monthly salary/ });
  await box.click();
  await expect(box).toBeChecked();
  await expect.poll(() => rowsOfSalary().length).toBe(1);
  expect(rowsOfSalary()[0]).toMatchObject({
    type: 'income',
    amount: 2400,
    date: salary.start_date,
  });

  await box.click();
  await expect(box).not.toBeChecked();
  await expect.poll(() => rowsOfSalary()[0].confirmed_at).toBeNull();
  expect(rowsOfSalary()).toHaveLength(1);
  expect(rowsOfSalary()[0].amount).toBe(2400);
});

test('an expense comes off safe to spend, an excluded one does not', async ({
  app,
  data,
}) => {
  seedPlan(data, 'monthly');
  data.expenses.push({
    ...data.expenses[0],
    id: 'moved',
    description: 'To savings',
    amount: 500,
    is_excluded: true,
  });
  await app.goto('/today');
  const slab = app.locator('.tile-slab');
  await expect(slab).toContainText('Left this month');
  await expect(slab).toContainText('655,50');
  await expect(slab).not.toContainText('Over budget');
});

for (const [name, path] of [
  ['today', '/today'],
  ['plan', '/plan'],
  ['payday', '/plan/payday'],
  ['trends', '/trends'],
  ['transaction', '/t/exp-1'],
] as const) {
  test(`screenshot full plan ${name}`, async ({ app, data }) => {
    seed(data);
    seedPlan(data, 'weekly');
    await app.goto(path);
    await app.waitForTimeout(2000);
    await app.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
  });
}

test('saves the month as a PDF', async ({ app, data }) => {
  seed(data);
  seedPlan(data, 'monthly');
  await app.goto('/trends');
  const download = app.waitForEvent('download');
  await app.getByRole('button', { name: 'Save as PDF' }).click();
  const file = await download;
  await file.saveAs(`${SHOTS}/report.pdf`);
  expect(file.suggestedFilename()).toMatch(/^budgard-\d{4}-\d{2}\.pdf$/);
});
