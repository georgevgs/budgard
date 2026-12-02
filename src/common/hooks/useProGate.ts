import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useSubscription } from '@/common/contexts/SubscriptionContext';
import { useUpgradeDialog } from '@/common/contexts/UpgradeDialogContext';
import { PRO_GATES, isCapGate, type ProGateName } from '@/constants/proGates';
import type { TranslateFunction } from '@/constants/translate';

type AllowOptions = {
  // Runs just before the upsell when the action is blocked — closing a popover
  // that would otherwise sit on top of the upgrade dialog, for example.
  onBlock?: () => void;
};

// The one way to ask "can this user do X?". Every gated action used to spell
// out the same three steps — check the plan, toast the limit, open the
// upgrade flow — at its own call site.
export const useProGate = () => {
  const { isPro } = useSubscription();
  const { openUpgradeWithReason } = useUpgradeDialog();
  const { t } = useTranslation();

  // True when the action may proceed. When it may not, this explains the limit
  // and opens the upgrade flow, so callers read
  // as `if (!allow('categories', categories.length)) return;`.
  const allow = useCallback(
    (
      name: ProGateName,
      currentCount: number = 0,
      options: AllowOptions = {},
    ): boolean => {
      if (isPro) {
        return true;
      }

      const gate = PRO_GATES[name];
      if (isCapGate(gate) && currentCount < gate.limit) {
        return true;
      }

      options.onBlock?.();

      openUpgradeWithReason(describeGate(gate, t));

      return false;
    },
    [isPro, openUpgradeWithReason, t],
  );

  return { isPro, allow };
};

// Cap gates interpolate their limit, pro-only gates name the feature.
const describeGate = (
  gate: (typeof PRO_GATES)[ProGateName],
  t: TranslateFunction,
): string => {
  if (isCapGate(gate)) {
    return t(gate.messageKey, { limit: gate.limit });
  } else {
    return t(gate.messageKey);
  }
};
