import { budgetApi } from '@/pages/plan/budgetApi';
import { categoriesApi } from '@/common/api/categoriesApi';
import { expensesApi } from '@/pages/expenses/expensesApi';
import { incomeApi } from '@/pages/income/incomeApi';
import { planApi } from '@/pages/plan/planApi';
import { recurringApi } from '@/pages/recurring/recurringApi';
import { reviewApi } from '@/pages/review/reviewApi';
import { settingsApi } from '@/pages/settings/settingsApi';
import { tagsApi } from '@/common/api/tagsApi';

export type { ExpenseWritePayload } from '@/common/api/dataAccess';

// One object over the per-feature API modules. Callers keep a single
// dataService.X() surface while each feature owns its own queries.
export const dataService = {
  ...budgetApi,
  ...categoriesApi,
  ...expensesApi,
  ...incomeApi,
  ...planApi,
  ...recurringApi,
  ...reviewApi,
  ...settingsApi,
  ...tagsApi,
};
