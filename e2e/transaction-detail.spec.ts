import { test, expect } from './fixtures/test';

test.describe('transaction detail', () => {
  test('links its category to Activity filtered to that category', async ({
    app,
    data,
  }) => {
    data.expenses.push({
      ...data.expenses[0],
      id: 'exp-bus',
      description: 'Bus pass',
      category_id: 'cat-transport',
    });

    await app.goto('/t/exp-1');
    await app.getByRole('link', { name: 'Show Groceries in Activity' }).click();

    await expect(app).toHaveURL(/\/activity\?category=cat-groceries/);
    await expect(
      app.getByRole('link', { name: /open weekly shop/i }),
    ).toBeVisible();
    await expect(app.getByRole('link', { name: /open bus pass/i })).toHaveCount(
      0,
    );
  });

  test('opens from an activity row and shows the transaction', async ({
    app,
  }) => {
    await app.goto('/activity');
    await app.getByRole('link', { name: /open weekly shop/i }).click();

    await expect(app).toHaveURL(/\/t\/exp-1$/);
    await expect(
      app.getByRole('heading', { name: 'Weekly shop' }),
    ).toBeVisible();
    await expect(
      app.getByRole('paragraph').filter({ hasText: '−24,50€' }),
    ).toBeVisible();
  });

  test('shows an uncategorized expense in Activity, its details, and Today', async ({
    app,
    data,
  }) => {
    data.expenses = data.expenses.map((transaction) => {
      if ('exp-1' === transaction.id) {
        return { ...transaction, category_id: null };
      } else {
        return transaction;
      }
    });

    await app.goto('/activity');
    const expense = app.getByRole('link', { name: /open weekly shop/i });
    await expect(expense.getByText('Uncategorized')).toBeVisible();
    await expense.click();

    await expect(app).toHaveURL(/\/t\/exp-1$/);
    await expect(
      app.getByRole('heading', { name: 'Weekly shop' }),
    ).toBeVisible();
    await expect(
      app.getByText('Uncategorized').filter({ visible: true }),
    ).toBeVisible();

    await app.goto('/today');
    await expect(expense).toBeVisible();
  });

  test('saves a note when the field loses focus', async ({ app, data }) => {
    await app.goto('/t/exp-1');

    await app.getByRole('button', { name: /add a note/i }).click();
    const note = app.getByLabel(/note/i);
    await note.fill('Split with Anna');
    await note.blur();

    await expect
      .poll(() => data.expenses.find((row) => row.id === 'exp-1')?.note)
      .toBe('Split with Anna');
  });

  test('opens from recent activity with the same detail route', async ({
    app,
  }) => {
    await app.goto('/today');
    await app.getByRole('link', { name: /open weekly shop/i }).click();

    await expect(app).toHaveURL(/\/t\/exp-1$/);
    await expect(
      app.getByRole('heading', { name: 'Weekly shop' }),
    ).toBeVisible();
  });

  // The exclusion has to reach every total, not just this screen.
  test('excluding a transaction removes it from the month total', async ({
    app,
    data,
  }) => {
    await app.goto('/today');
    // 24.50 spent, 1500 budget -> 1475.50 left. Exact, because the budget
    // figure also appears in the slab's "x of y" progress line, and this
    // assertion is about the slab's figure, which is the whole answer.
    await expect(app.getByText('1.475,50€', { exact: true })).toBeVisible();

    await app.goto('/t/exp-1');
    await app.getByRole('switch').click();

    await expect
      .poll(() => data.expenses.find((row) => row.id === 'exp-1')?.is_excluded)
      .toBe(true);

    await app.goto('/today');
    await expect(app.getByText('1.500,00€', { exact: true })).toBeVisible();
  });

  test('a deleted transaction gets a real answer, not a blank screen', async ({
    app,
  }) => {
    await app.goto('/t/does-not-exist');

    await expect(app.getByText(/no longer here/i)).toBeVisible();
    await expect(
      app.getByRole('link', { name: /back to activity/i }),
    ).toBeVisible();
  });
});
