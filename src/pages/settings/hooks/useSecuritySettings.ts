import { useState } from 'react';
import { authApi } from '@/common/api/authApi';

export const useSecuritySettings = () => {
  const [isConfirmingSignOutAll, setIsConfirmingSignOutAll] = useState(false);

  return {
    isConfirmingSignOutAll,
    setIsConfirmingSignOutAll,
    handleSignOutEverywhere: async () => {
      setIsConfirmingSignOutAll(false);
      await authApi.signOutEverywhere();
    },
  };
};
