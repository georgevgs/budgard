import type { ReactNode } from 'react';
import { useDataLayer } from '@/common/hooks/data/useDataLayer';
import {
  DataActionsContext,
  DataConfigContext,
  ExpensesDataContext,
  IncomesDataContext,
  CategoriesDataContext,
  TagsDataContext,
  RecurringDataContext,
  PlanBooksContext,
} from '@/common/contexts/DataContext';

// Eight contexts rather than one: a mutation to expenses must not re-render
// every consumer of the category list. All of the logic behind them lives in
// useDataLayer — this file is the tree that distributes it.
export const DataProvider = ({ children }: { children: ReactNode }) => {
  const {
    actions,
    config,
    categoriesSlice,
    recurringSlice,
    expenses,
    incomes,
    tags,
    planBooks,
  } = useDataLayer();

  return (
    <DataActionsContext.Provider value={actions}>
      <DataConfigContext.Provider value={config}>
        <ExpensesDataContext.Provider value={expenses}>
          <IncomesDataContext.Provider value={incomes}>
            <CategoriesDataContext.Provider value={categoriesSlice}>
              <TagsDataContext.Provider value={tags}>
                <RecurringDataContext.Provider value={recurringSlice}>
                  <PlanBooksContext.Provider value={planBooks}>
                    {children}
                  </PlanBooksContext.Provider>
                </RecurringDataContext.Provider>
              </TagsDataContext.Provider>
            </CategoriesDataContext.Provider>
          </IncomesDataContext.Provider>
        </ExpensesDataContext.Provider>
      </DataConfigContext.Provider>
    </DataActionsContext.Provider>
  );
};
