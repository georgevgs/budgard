import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { authApi } from '@/common/api/authApi';
import { useToast } from '@/common/hooks/useToast';

export const useSecuritySettings = () => {
  const { t } = useTranslation();
  const { toast } = useToast();
  const [isConfirmingSignOutAll, setIsConfirmingSignOutAll] = useState(false);

  return {
    isConfirmingSignOutAll,
    setIsConfirmingSignOutAll,
    handleSignOutEverywhere: async () => {
      setIsConfirmingSignOutAll(false);
      const result = await authApi.signOutEverywhere();
      if (null !== result.error) {
        toast({
          title: t('security.sessions.signOutEverywhereFailed'),
          variant: 'destructive',
        });
      }
    },
  };
};
