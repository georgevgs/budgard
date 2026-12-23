import type { Page } from '@playwright/test';
import { PRO_SUBSCRIPTION, seedPlan } from './fixtures/planSeed';
import { seed } from './fixtures/screensSeed';
import { expect, failNextBackendRequest, test } from './fixtures/test';

const SHOTS = 'test-results/full-plan';

const next = (app: Page) =>
  app.getByRole('button', { name: 'Continue', exact: true });

const goToResult = async (app: Page) => {
  await next(app).click();
  await next(app).click();
  await next(app).click();
};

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

test('previews a plan, starts it at the top and can go back', async ({
  app,
  data,
}) => {
  seed(data);
  data.subscriptions.push(PRO_SUBSCRIPTION);
  await app.goto('/plan');
  await app.getByRole('button', { name: /See what is yours to spend/ }).click();

  await expect(app.getByRole('heading', { level: 1 })).toHaveText(
    'What comes in this month?',
  );
  await expect(app.getByText('4.800€')).toBeVisible();
  await next(app).click();
  await expect(app.getByText('4.677,10€')).toBeVisible();
  await next(app).click();
  await app.getByRole('button', { name: '10%', exact: true }).click();
  await expect(app.getByText('4.197,10€')).toBeVisible();
  await next(app).click();
  expect(data.plan_allocations).toHaveLength(0);
  await expect(app.getByText('4.197,10€')).toBeVisible();
  await app.getByRole('button', { name: 'Use this plan' }).click();

  // Plan opens on the sum the setup ended with, before it is saved.
  await expect(app).toHaveURL(/\/plan$/);
  await expect(app.getByRole('heading', { name: 'Limits' })).toBeVisible();
  await expect(app.getByText('4.197,10€')).toBeVisible();
  expect(await app.evaluate(() => window.scrollY)).toBe(0);
  await expect.poll(() => data.budget_plans).toHaveLength(1);
  expect(
    findRow(data.recurring_expenses, 'id', 'rec-1').allocation_id,
  ).toBeTruthy();

  await app.getByRole('button', { name: 'Plan settings' }).click();
  await app.getByRole('button', { name: /Use the simple budget/ }).click();
  const setup = app.getByRole('button', { name: /See what is yours to spend/ });
  await setup.click();
  // The plan that was switched off comes back as it was, without a preview.
  await expect(app.getByRole('heading', { name: 'Limits' })).toBeVisible();
  expect(await app.evaluate(() => window.scrollY)).toBe(0);
  await expect.poll(() => data.budget_plans[0].is_enabled).toBe(true);
});

for (const [name, path] of [
  [/^Payday/, '/plan/payday'],
  [/^Recurring bills/, '/recurring'],
] as const) {
  test(`plan settings closes on the way to ${path}`, async ({ app, data }) => {
    seed(data);
    seedPlan(data, 'monthly');
    await app.goto('/plan');
    await app.getByRole('button', { name: 'Plan settings' }).click();
    await app.getByRole('dialog').getByRole('button', { name }).click();

    await expect(app).toHaveURL(new RegExp(`${path}$`));
    await expect(app.getByRole('dialog')).toHaveCount(0);
  });
}

test('goes through the setup again and keeps the rest of the plan', async ({
  app,
  data,
}) => {
  seed(data);
  seedPlan(data, 'monthly');
  const before = data.plan_allocations.map((row) => ({ ...row }));
  await app.goto('/plan');
  await app.getByRole('button', { name: 'Plan settings' }).click();
  await app.getByRole('button', { name: /Go through the setup again/ }).click();

  await expect(app.getByRole('heading', { level: 1 })).toHaveText(
    'What comes in this month?',
  );
  await next(app).click();
  await expect(
    app.getByRole('listitem').filter({ hasText: 'Car insurance' }),
  ).toContainText('40€');
  await app.getByRole('button', { name: 'Add a bill' }).click();
  const sheet = app.getByRole('dialog');
  await sheet.getByPlaceholder('0,00').fill('600');
  await sheet.getByPlaceholder('e.g. Netflix subscription').fill('Rent');
  await sheet.getByRole('button', { name: 'Create' }).click();
  await expect(
    app.getByRole('listitem').filter({ hasText: 'Rent' }),
  ).toContainText('600€');
  await app.screenshot({ path: `${SHOTS}/review-bills.png`, fullPage: true });
  await next(app).click();
  await app.getByLabel('Amount for Index fund').fill('300');
  await app.screenshot({ path: `${SHOTS}/review-savings.png`, fullPage: true });
  await next(app).click();
  await expect(app.getByText('3.587,10€').first()).toBeVisible();
  expect(data.plan_allocations).toEqual(before);
  await app.screenshot({ path: `${SHOTS}/review-result.png`, fullPage: true });
  await app.getByRole('button', { name: 'Save plan' }).click();

  await expect(app).toHaveURL(/\/plan$/);
  await expect(app.getByText('3.587,10€').first()).toBeVisible();
  await expect
    .poll(() => findRow(data.plan_allocations, 'id', 'al-fund').amount_minor)
    .toBe(30_000);
  await expect
    .poll(
      () =>
        findRow(data.recurring_expenses, 'description', 'Rent').allocation_id,
    )
    .toBe('al-bills');
  expect(findRow(data.plan_allocations, 'id', 'al-bills').amount_minor).toBe(
    72_290,
  );
  expect(data.plan_allocations).toHaveLength(before.length);
});

test('offers the setup at the top to whoever never had a plan', async ({
  app,
  data,
}) => {
  seed(data);
  await app.goto('/plan');
  const setup = app.getByRole('button', { name: /See what is yours to spend/ });
  await expect(setup).toBeInViewport({ ratio: 1 });
  const firstCard = app.locator('.surface-card-flush, .surface-card').first();
  await expect(firstCard).toContainText('See what is yours to spend');
  await app.screenshot({ path: `${SHOTS}/first-plan.png` });
});

test('asks for the income it does not know and saves it with the plan', async ({
  app,
  data,
}) => {
  data.subscriptions.push(PRO_SUBSCRIPTION);
  data.expenses = data.expenses.filter((row) => 'income' !== row.type);
  await app.goto('/plan/start');
  await expect(next(app)).toBeDisabled();
  await app.getByLabel('What do you earn in a month?').fill('2000');
  await goToResult(app);
  await app.getByRole('button', { name: 'Use this plan' }).click();

  await expect(app).toHaveURL(/\/plan$/);
  await expect(app.getByText('To spend', { exact: true })).toBeVisible();
  expect(
    data.recurring_expenses.filter((row) => 'income' === row.type),
  ).toMatchObject([{ amount: 2000, frequency: 'monthly', active: true }]);
});

test('a free account sees the preview, only using it asks to upgrade', async ({
  app,
  data,
}) => {
  await app.goto('/plan');
  await app.getByRole('button', { name: /See what is yours to spend/ }).click();
  await goToResult(app);
  await expect(app.getByText(/full plan is a Pro feature/)).toHaveCount(0);
  await app.getByRole('button', { name: 'Use this plan' }).click();

  await expect(app.getByText(/full plan is a Pro feature/)).toBeVisible();
  expect(data.plan_allocations).toHaveLength(0);
});

test('a start that fails goes back to the simple budget', async ({
  app,
  data,
}) => {
  data.subscriptions.push(PRO_SUBSCRIPTION);
  await app.goto('/plan/start');
  await next(app).click();
  await next(app).click();
  await app.getByLabel('Amount', { exact: true }).fill('50');
  await next(app).click();
  failNextBackendRequest('plan_allocations', 500, 'XX000', 'down');
  await app.getByRole('button', { name: 'Use this plan' }).click();

  await expect(app.getByText('Your plan could not be created')).toBeVisible();
  await expect(
    app.getByRole('button', { name: /See what is yours to spend/ }),
  ).toBeVisible();
  expect(data.budget_plans).toHaveLength(0);
});

test('a bill is added without leaving the setup', async ({ app, data }) => {
  seed(data);
  await app.goto('/plan/start');
  await next(app).click();
  await app.getByRole('button', { name: 'Add a bill' }).click();
  const sheet = app.getByRole('dialog');
  await sheet.getByPlaceholder('e.g. Netflix subscription').fill('Rent');
  await sheet.getByPlaceholder('0,00').fill('600');
  await sheet.getByRole('button', { name: 'Create' }).click();

  await expect(sheet).toHaveCount(0);
  await expect(
    app.getByRole('listitem').filter({ hasText: 'Rent' }),
  ).toContainText('600€');
  await expect(app.getByText('4.077,10€')).toBeVisible();
});

test('a line of the result goes back to its question', async ({
  app,
  data,
}) => {
  seed(data);
  await app.goto('/plan/start');
  await goToResult(app);
  await app.getByRole('button', { name: /^Bills/ }).click();

  await expect(
    app.getByRole('heading', { name: 'Which bills do you pay?' }),
  ).toBeVisible();
});

test('screenshot full plan start', async ({ app, data }) => {
  seed(data);
  await app.goto('/plan/start');
  for (const step of ['income', 'bills', 'savings', 'result']) {
    await app.waitForTimeout(1000);
    await app.screenshot({
      path: `${SHOTS}/start-${step}.png`,
      fullPage: true,
    });
    if ('result' !== step) {
      await next(app).click();
    }
  }
});

test('adds an allocation with a new account and the bills it pays', async ({
  app,
  data,
}) => {
  seed(data);
  seedPlan(data, 'monthly');
  await app.goto('/plan');
  await app.getByRole('button', { name: 'Add a bill' }).click();
  const sheet = app.getByRole('dialog');
  await expect(
    sheet.getByText(/covers all your recurring bills/),
  ).toBeVisible();
  await sheet.getByRole('button', { name: 'Something else' }).click();
  await expect(
    sheet.getByRole('button', { name: 'Bills', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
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
  await expect
    .poll(() => findRow(data.recurring_expenses, 'id', 'rec-car').allocation_id)
    .not.toBe('al-car');
  const saved = findRow(data.plan_allocations, 'name', 'Insurance');
  expect(saved.amount_minor).toBe(4000);
  expect(saved.payment_source_id).toBe(
    findRow(data.payment_sources, 'name', 'Bills pot').id,
  );
  expect(findRow(data.recurring_expenses, 'id', 'rec-car').allocation_id).toBe(
    saved.id,
  );
});

test('trying a failed save again adds its new account once', async ({
  app,
  data,
}) => {
  seed(data);
  seedPlan(data, 'monthly');
  await app.goto('/plan');
  await app.getByRole('button', { name: /^Going out/ }).click();
  const sheet = app.getByRole('dialog');
  await sheet.getByLabel('Amount', { exact: true }).fill('230');
  await sheet.getByRole('button', { name: /^Name, account/ }).click();
  // What was typed comes along.
  await expect(sheet.getByLabel('Amount', { exact: true })).toHaveValue('230');
  await sheet.getByRole('combobox').click();
  await app.getByRole('option', { name: 'New account' }).click();
  await sheet.getByLabel('Account name').fill('Fun card');
  failNextBackendRequest('plan_allocations', 500, 'PGRST000', 'down');
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();
  await app.getByRole('button', { name: 'Try again' }).click();

  await expect
    .poll(
      () => findRow(data.plan_allocations, 'id', 'al-fun').payment_source_id,
    )
    .toBe(findRow(data.payment_sources, 'name', 'Fun card').id);
  expect(
    data.payment_sources.filter((source) => 'Fun card' === source.name),
  ).toHaveLength(1);
});

test('an amount changes before the server answers, a failure puts it back', async ({
  app,
  data,
}) => {
  seed(data);
  seedPlan(data, 'monthly');
  const answer = Promise.withResolvers<void>();
  await app.route('**/rest/v1/plan_allocations*', async (route) => {
    if ('PATCH' === route.request().method()) {
      await answer.promise;
      await route.fulfill({ status: 500, json: { message: 'down' } });
    } else {
      await route.fallback();
    }
  });
  await app.goto('/plan');
  const row = app.getByRole('button', { name: /^Going out/ });
  await row.click();
  const sheet = app.getByRole('dialog');
  await sheet.getByLabel('Amount', { exact: true }).fill('310');
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();

  await expect(sheet).toHaveCount(0);
  await expect(row).toContainText('of 310€');

  answer.resolve();
  await expect(app.getByText('Your plan could not be saved')).toBeVisible();
  await expect(row).toContainText('of 200€');
});

test('a device that knows the plan reads all of it in one go', async ({
  app,
  data,
}) => {
  seed(data);
  seedPlan(data, 'monthly');
  await app.goto('/plan');
  await expect(app.getByRole('button', { name: /^Going out/ })).toBeVisible();
  // The snapshot is written a moment after the data settles.
  await expect
    .poll(() =>
      app.evaluate(() =>
        JSON.stringify(window.localStorage).includes('al-fun'),
      ),
    )
    .toBe(true);

  const answer = Promise.withResolvers<void>();
  await app.route('**/rest/v1/budget_plans*', async (route) => {
    await answer.promise;
    await route.fallback();
  });
  const allocations = app.waitForRequest(/rest\/v1\/plan_allocations/);
  await app.reload();
  await allocations;
  answer.resolve();
});

test('the amount sheet shows what it leaves to spend, by step and by suggestion', async ({
  app,
  data,
}) => {
  seed(data);
  seedPlan(data, 'monthly');
  await app.goto('/plan');
  await app.getByRole('button', { name: /^Car insurance/ }).click();
  const sheet = app.getByRole('dialog');
  await expect(sheet.getByText('Leaves 4.237,10€ to spend')).toBeVisible();
  await sheet.getByRole('button', { name: '10€ more' }).click();
  await expect(sheet.getByText('Leaves 4.227,10€ to spend')).toBeVisible();
  await sheet.getByRole('button', { name: /To be ready by/ }).click();
  await expect(
    sheet.getByRole('button', { name: /To be ready by/ }),
  ).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();

  await expect(
    app.getByRole('listitem').filter({ hasText: 'Car insurance' }),
  ).toContainText('On track');
});

test('adds what the plan does not cover yet in one tap', async ({
  app,
  data,
}) => {
  seed(data);
  seedPlan(data, 'monthly');
  findRow(data.recurring_expenses, 'id', 'rec-3').allocation_id = null;
  await app.goto('/plan');
  await app.getByRole('button', { name: 'Add a bill' }).click();
  await app
    .getByRole('dialog')
    .getByRole('button', { name: /Train pass/ })
    .click();

  await expect(app.getByRole('dialog')).toHaveCount(0);
  await expect(app.getByRole('button', { name: /^Train pass/ })).toBeVisible();
  await expect
    .poll(() => findRow(data.recurring_expenses, 'id', 'rec-3').allocation_id)
    .toBeTruthy();
  expect(findRow(data.plan_allocations, 'name', 'Train pass')).toMatchObject({
    kind: 'fixed',
    amount_minor: 2900,
  });
});

for (const amount of ['40', '1.250,75', '1.000.000,00']) {
  test(`shows all of ${amount} at a large text size`, async ({ app, data }) => {
    seed(data);
    seedPlan(data, 'monthly');
    await app.goto('/plan');
    await app.addStyleTag({ content: 'html { font-size: 28px !important; }' });
    await app.getByRole('button', { name: /^Car insurance/ }).click();
    const sheet = app.getByRole('dialog');
    const field = sheet.getByLabel('Amount', { exact: true });
    await field.fill(amount);
    const cut = await field.evaluate(
      (input: HTMLInputElement) => input.scrollWidth - input.clientWidth,
    );
    const figureEnd = await sheet
      .locator('label > span:last-child')
      .evaluate((symbol) => symbol.getBoundingClientRect().right);
    const buttonStart = await sheet
      .getByRole('button', { name: '10€ more' })
      .evaluate((button) => button.getBoundingClientRect().left);

    expect(cut).toBeLessThanOrEqual(0);
    expect(figureEnd).toBeLessThanOrEqual(buttonStart);
  });
}

test('asks for the amount only the user knows', async ({ app, data }) => {
  seed(data);
  seedPlan(data, 'monthly');
  await app.goto('/plan');
  await app.getByRole('button', { name: 'Add savings' }).click();
  const sheet = app.getByRole('dialog');
  await sheet.getByRole('button', { name: /^Trip/ }).click();
  await expect(sheet.getByLabel('Name', { exact: true })).toHaveValue('Trip');
  await expect(
    sheet.getByRole('button', { name: 'Save', exact: true }),
  ).toBeDisabled();
});

for (const [name, button] of [
  ['amount', /^Going out/],
  ['add-savings', 'Add savings'],
] as const) {
  test(`screenshot full plan sheet ${name}`, async ({ app, data }) => {
    seed(data);
    seedPlan(data, 'monthly');
    await app.goto('/plan');
    await app.getByRole('button', { name: button }).click();
    await app.waitForTimeout(900);
    await app.screenshot({ path: `${SHOTS}/sheet-${name}.png` });
  });
}

test('a late target is put right from its row', async ({ app, data }) => {
  seed(data);
  seedPlan(data, 'monthly');
  await app.goto('/plan');
  const car = app.getByRole('listitem').filter({ hasText: 'Car insurance' });
  await expect(car).toContainText('Needs more');
  await car.getByRole('button', { name: /^Set to .* a month$/ }).click();

  await expect(car).toContainText('On track');
  await expect
    .poll(() => findRow(data.plan_allocations, 'id', 'al-car').amount_minor)
    .toBeGreaterThan(4000);
  expect(findRow(data.recurring_expenses, 'id', 'rec-car').allocation_id).toBe(
    'al-car',
  );
});

test('Payday is one tap from the plan until every transfer is made', async ({
  app,
  data,
}) => {
  seed(data);
  seedPlan(data, 'monthly');
  await app.goto('/plan');
  await app.getByRole('link', { name: /^Move 412,90€/ }).click();
  await expect(app.getByRole('checkbox', { name: /Everyday/ })).toHaveCount(0);
  await app.getByRole('button', { name: 'Mark all as moved' }).click();
  await app.getByRole('button', { name: 'Back' }).click();

  await expect(app.getByRole('heading', { name: 'Limits' })).toBeVisible();
  await expect(app.getByRole('link', { name: /^Move / })).toHaveCount(0);
});

const fundedNow = (data: {
  plan_fundings: Record<string, unknown>[];
}): string[] => {
  const today = new Date();
  const month = `${today.getFullYear()}-${(today.getMonth() + 1).toString().padStart(2, '0')}-01`;

  return data.plan_fundings
    .filter((row) => month === row.month)
    .map((row) => row.allocation_id as string)
    .sort();
};

test('payday marks transfers once and never writes an expense', async ({
  app,
  data,
}) => {
  seed(data);
  seedPlan(data, 'monthly');
  const before = data.expenses.length;
  await app.goto('/plan/payday');
  // The trip was moved before the insurance was planned.
  const savings = app.getByRole('checkbox', { name: /To Savings account/ });
  await expect(savings).toHaveCount(2);
  await app.getByRole('checkbox', { name: /Car insurance/ }).click();
  await expect(savings).toHaveCount(1);
  await expect(savings).toBeChecked();
  await expect(savings).toContainText('190€');
  await expect.poll(() => fundedNow(data)).toEqual(['al-car', 'al-trip']);
  // One tap takes the whole transfer back.
  await savings.click();
  await expect(savings).not.toBeChecked();
  await expect.poll(() => fundedNow(data)).toEqual([]);
  await app.getByRole('button', { name: 'Mark all as moved' }).click();
  await expect(
    app.getByRole('button', { name: 'Mark all as moved' }),
  ).toHaveCount(0);
  await expect(app.getByText('Everything is in its place.')).toBeVisible();
  await expect
    .poll(() => fundedNow(data))
    .toEqual(['al-bills', 'al-car', 'al-fund', 'al-trip']);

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
  // An income logged by hand is already in, there is nothing to confirm.
  await expect(
    app.getByRole('checkbox', { name: /August salary/ }),
  ).toHaveCount(0);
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
  await expect(slab).toContainText('1.812,60');
  await expect(slab).not.toContainText('Over budget');
});

test('Plan and Today show the same figure', async ({ app, data }) => {
  seed(data);
  seedPlan(data, 'weekly');
  await app.goto('/plan');
  const week = app.locator('dt', { hasText: 'This week' }).locator('+ dd');
  const left = (await week.innerText()).replace('€ left', '');
  await app.goto('/today');
  const slab = app.locator('.tile-slab');
  await expect(slab).toContainText('Left this week');
  await expect(slab).toContainText(left);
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
