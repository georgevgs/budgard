import type { ReactNode } from 'react';
import { useDataLayer } from '@/common/hooks/data/useDataLayer';
import {
  DataActionsContext,
  DataConfigContext,
  ExpensesDataContext,
  IncomesDataContext,
  CategoriesDataContext,
  TagsDataContext,
  TemplatesDataContext,
  RecurringDataContext,
  CategoryBudgetsDataContext,
} from '@/common/contexts/DataContext';

// Nine contexts rather than one: a mutation to expenses must not re-render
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
    templates,
    categoryBudgets,
  } = useDataLayer();

  return (
    <DataActionsContext.Provider value={actions}>
      <DataConfigContext.Provider value={config}>
        <ExpensesDataContext.Provider value={expenses}>
          <IncomesDataContext.Provider value={incomes}>
            <CategoriesDataContext.Provider value={categoriesSlice}>
              <TagsDataContext.Provider value={tags}>
                <TemplatesDataContext.Provider value={templates}>
                  <RecurringDataContext.Provider value={recurringSlice}>
                    <CategoryBudgetsDataContext.Provider
                      value={categoryBudgets}
                    >
                      {children}
                    </CategoryBudgetsDataContext.Provider>
                  </RecurringDataContext.Provider>
                </TemplatesDataContext.Provider>
              </TagsDataContext.Provider>
            </CategoriesDataContext.Provider>
          </IncomesDataContext.Provider>
        </ExpensesDataContext.Provider>
      </DataConfigContext.Provider>
    </DataActionsContext.Provider>
  );
};
