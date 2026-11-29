import type { ReactNode } from 'react';
import { useAuth } from '@/common/contexts/AuthContext';
import { FinancialSpaceContext } from '@/common/contexts/FinancialSpaceContext';

type FinancialSpaceProviderProps = {
  children: ReactNode;
};

// Every read and write is scoped to the signed-in user's own data.
export const FinancialSpaceProvider = ({
  children,
}: FinancialSpaceProviderProps) => {
  const { session } = useAuth();
  const activeOwnerId = getOwnerId(session);

  return (
    <FinancialSpaceContext.Provider value={{ activeOwnerId }}>
      {children}
    </FinancialSpaceContext.Provider>
  );
};

const getOwnerId = (session: ReturnType<typeof useAuth>['session']): string => {
  if (null === session) {
    return '';
  }

  return session.user.id;
};
