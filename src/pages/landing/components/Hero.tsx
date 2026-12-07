import { Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import ArrowRight from 'lucide-react/dist/esm/icons/arrow-right';
import Download from 'lucide-react/dist/esm/icons/download';
import TodayPreview from '@/pages/landing/components/TodayPreview/TodayPreview';
import { Button } from '@/common/ui/button';
import { useInstallPrompt } from '@/pages/landing/hooks/useInstallPrompt';
import { TileLabel } from '@/common/components/bento';
import { lazyWithRetry } from '@/constants/lazyWithRetry';

type DialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const loadIosInstallModal = () =>
  import('@/pages/landing/components/IosInstallModal');

const IosInstallModal = lazyWithRetry<DialogProps>(() =>
  loadIosInstallModal().then((module) => ({ default: module.IosInstallModal })),
);

type HeroProps = {
  onGetStarted: () => void;
};

export const Hero = ({ onGetStarted }: HeroProps) => {
  const { t } = useTranslation();
  const install = useInstallPrompt();
  const [isIosModalOpen, setIsIosModalOpen] = useState(false);
  const [hasRequestedIosModal, setHasRequestedIosModal] = useState(false);
  const shouldShowInstall =
    false === install.isStandalone &&
    (install.isIosSafari || install.isAndroidInstallable);

  const handleInstall = () => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    if (install.isIosSafari) {
      setHasRequestedIosModal(true);
      setIsIosModalOpen(true);
    } else {
      void install.triggerAndroidInstall();
    }
  };

  return (
    <section id="top" className="overflow-hidden bg-background">
      <div className="landing-gutter mx-auto grid max-w-6xl grid-cols-1 items-center gap-14 pt-14 pb-20 sm:pt-24 sm:pb-28 lg:grid-cols-[minmax(0,1fr)_minmax(22rem,25rem)] lg:gap-24">
        <div className="max-w-xl">
          <div>
            <TileLabel>{t('landing.hero.eyebrow')}</TileLabel>
            <h1 className="mt-5 type-slab text-[2.9rem] leading-[0.96] text-foreground sm:text-[4rem] lg:text-[4.5rem]">
              {t('landing.hero.headingLine1')}
              <br />
              <span className="text-muted-foreground">
                {t('landing.hero.headingLine2')}
              </span>
            </h1>
            <p className="mt-6 max-w-lg text-base leading-relaxed text-muted-foreground sm:text-lg">
              {t('landing.hero.subtitle')}
            </p>
          </div>
          <div>
            <div className="mt-9 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
              <Button
                size="lg"
                onClick={onGetStarted}
                className="group lift h-auto min-h-13 rounded-[1.625rem] px-8 py-2 text-base leading-snug whitespace-normal"
              >
                {t('landing.hero.primaryCta')}
                <ArrowRight className="ml-1 h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
              </Button>
              <InstallButton
                isVisible={shouldShowInstall}
                onInstall={handleInstall}
              />
            </div>
          </div>
          <div>
            <p className="mt-6 max-w-lg text-xs leading-relaxed text-muted-foreground">
              {t('landing.hero.trust')}
            </p>
          </div>
        </div>
        <div className="mx-auto w-full max-w-[25rem]">
          <TodayPreview />
        </div>
      </div>
      <LazyIosInstallModal
        isVisible={hasRequestedIosModal}
        open={isIosModalOpen}
        onOpenChange={setIsIosModalOpen}
      />
    </section>
  );
};

const InstallButton = ({
  isVisible,
  onInstall,
}: {
  isVisible: boolean;
  onInstall: () => void;
}) => {
  const { t } = useTranslation();

  if (isVisible) {
    return (
      <Button
        size="lg"
        variant="secondary"
        onClick={onInstall}
        className="h-13 rounded-full px-7 text-base"
      >
        <Download className="mr-1 h-4 w-4" />
        {t('landing.hero.installCta')}
      </Button>
    );
  } else {
    return null;
  }
};

const LazyIosInstallModal = ({
  isVisible,
  open,
  onOpenChange,
}: { isVisible: boolean } & DialogProps) => {
  if (isVisible) {
    return (
      <Suspense fallback={null}>
        <IosInstallModal open={open} onOpenChange={onOpenChange} />
      </Suspense>
    );
  } else {
    return null;
  }
};
