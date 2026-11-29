import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { ScrollSafeDropdownMenuTrigger } from '@/common/components/common/ScrollSafeDropdownMenuTrigger';
import type { TranslateFunction } from '@/constants/translate';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '@/common/ui/dropdown-menu';
import { Button } from '@/common/ui/button';
import Settings from 'lucide-react/dist/esm/icons/settings';
import Sparkles from 'lucide-react/dist/esm/icons/sparkles';
import { useAuth } from '@/common/contexts/AuthContext';
import { useSubscription } from '@/common/contexts/SubscriptionContext';
import { useUpgradeDialog } from '@/common/contexts/UpgradeDialogContext';

// The header's only menu: the account itself.
export const ProfileMenu = () => {
  const { t } = useTranslation();
  const { session } = useAuth();
  const navigate = useNavigate();
  const { isPro } = useSubscription();
  const { openUpgrade } = useUpgradeDialog();
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  if (!session?.user) {
    return null;
  }

  const initial = getInitial(session.user.email);

  return (
    <DropdownMenu open={isMenuOpen} onOpenChange={setIsMenuOpen}>
      <ScrollSafeDropdownMenuTrigger
        asChild
        isOpen={isMenuOpen}
        onOpenChange={setIsMenuOpen}
      >
        <Button
          variant="ghost"
          size="icon"
          className="h-11 w-11 rounded-full bg-foreground p-0 text-background hover:bg-foreground/90"
          aria-label={t('navigation.openProfileMenu')}
        >
          <span className="type-heading text-[1.0625rem]">{initial}</span>
        </Button>
      </ScrollSafeDropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {renderEmail(session.user.email, t)}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() => navigate('/settings', { viewTransition: true })}
        >
          <Settings className="h-4 w-4" />
          {t('navigation.settings')}
        </DropdownMenuItem>
        {renderUpgradeItem(isPro, openUpgrade, t)}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

const getInitial = (email: string | undefined): string => {
  if (!email) {
    return '?';
  }

  return email.charAt(0).toUpperCase();
};

const renderEmail = (email: string | undefined, t: TranslateFunction) => {
  if (!email) {
    return null;
  }

  return (
    <DropdownMenuLabel className="font-normal">
      <div className="flex flex-col gap-0.5">
        <span className="text-xs text-muted-foreground">
          {t('navigation.signedInAs')}
        </span>
        <span className="text-sm font-medium truncate">{email}</span>
      </div>
    </DropdownMenuLabel>
  );
};

const renderUpgradeItem = (
  isPro: boolean,
  openUpgrade: () => void,
  t: TranslateFunction,
) => {
  if (isPro) {
    return null;
  }

  return (
    <DropdownMenuItem onClick={openUpgrade}>
      <Sparkles className="h-4 w-4 text-primary-ink" />
      {t('navigation.upgrade')}
    </DropdownMenuItem>
  );
};
