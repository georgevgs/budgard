import { useMemo, useState, type ReactNode } from 'react';
import type { ProPlanId } from '@/constants/proPlans';
import { UpgradeDialogContext } from '@/common/contexts/UpgradeDialogContext';

export const UpgradeDialogProvider = ({
  children,
}: {
  children: ReactNode;
}) => {
  const [isUpgradeOpen, setIsUpgradeOpen] = useState(false);
  const [preferredPlan, setPreferredPlan] = useState<ProPlanId>('yearly');
  const [reason, setReason] = useState<string | null>(null);

  const value = useMemo(
    () => ({
      isUpgradeOpen,
      preferredPlan,
      reason,
      openUpgrade: (plan?: ProPlanId) => {
        // Strict value check, not truthiness: call sites like
        // onClick={openUpgrade} pass a MouseEvent as the first argument.
        if (plan === 'monthly' || plan === 'yearly') {
          setPreferredPlan(plan);
        }
        setReason(null);
        setIsUpgradeOpen(true);
      },
      openUpgradeWithReason: (nextReason: string) => {
        setReason(nextReason);
        setIsUpgradeOpen(true);
      },
      closeUpgrade: () => setIsUpgradeOpen(false),
    }),
    [isUpgradeOpen, preferredPlan, reason],
  );

  return (
    <UpgradeDialogContext.Provider value={value}>
      {children}
    </UpgradeDialogContext.Provider>
  );
};
