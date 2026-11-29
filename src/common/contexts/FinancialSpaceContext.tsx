import { createContext, useContext } from 'react';

export type FinancialSpaceContextValue = {
  activeOwnerId: string;
};

export const FinancialSpaceContext =
  createContext<FinancialSpaceContextValue | null>(null);

export const useFinancialSpace = () => {
  const context = useContext(FinancialSpaceContext);
  if (!context) {
    throw new Error(
      'useFinancialSpace must be used within a FinancialSpaceProvider',
    );
  }

  return context;
};
