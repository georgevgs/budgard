import { useTranslation } from 'react-i18next';
import ShieldCheck from 'lucide-react/dist/esm/icons/shield-check';
import { Button } from '@/common/ui/button';
import { SurfaceCard } from '@/common/components/common/SurfaceCard';
import { ConfirmDestructiveDialog } from '@/common/components/common/ConfirmDestructiveDialog';
import { useSecuritySettings } from '@/pages/settings/hooks/useSecuritySettings';

export const SecuritySection = () => {
  const { t } = useTranslation();
  const security = useSecuritySettings();

  return (
    <section className="space-y-2">
      <p className="tile-label">{t('security.title')}</p>
      <SurfaceCard>
        <div className="space-y-3 p-4">
          <p className="flex items-center gap-2 text-sm font-medium">
            <ShieldCheck
              className="h-4 w-4 text-income-ink"
              aria-hidden="true"
            />
            {t('security.sessions.label')}
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {t('security.sessions.description')}
          </p>
          <Button
            type="button"
            variant="secondary"
            className="w-full rounded-full bg-background hover:bg-background/70"
            onClick={() => security.setIsConfirmingSignOutAll(true)}
          >
            {t('security.sessions.signOutEverywhere')}
          </Button>
        </div>
      </SurfaceCard>

      <ConfirmDestructiveDialog
        open={security.isConfirmingSignOutAll}
        title={t('security.sessions.signOutEverywhere')}
        description={t('security.sessions.signOutConfirm')}
        confirmLabel={t('security.sessions.signOutEverywhere')}
        onOpenChange={(open) => {
          if (false === open) {
            security.setIsConfirmingSignOutAll(false);
          }
        }}
        onConfirm={security.handleSignOutEverywhere}
      />
    </section>
  );
};
