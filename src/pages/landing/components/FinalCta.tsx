import { useTranslation } from 'react-i18next';
import { Button } from '@/common/ui/button';
import ArrowRight from 'lucide-react/dist/esm/icons/arrow-right';
import { Reveal } from '@/pages/landing/components/Reveal';

type FinalCtaProps = {
  onGetStarted: () => void;
};

export const FinalCta = ({ onGetStarted }: FinalCtaProps) => {
  const { t } = useTranslation();

  return (
    <section className="bg-background">
      <div className="landing-gutter mx-auto max-w-6xl py-20 sm:py-28">
        <Reveal>
          <div className="tile-ink px-6 py-12 text-center sm:px-12 sm:py-16">
            <h2 className="type-slab text-4xl leading-[1.04] sm:text-5xl md:text-6xl">
              {t('landing.finalCta.heading')}
            </h2>
            <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed opacity-70 sm:text-lg">
              {t('landing.finalCta.body')}
            </p>
            <Button
              size="lg"
              onClick={onGetStarted}
              className="mt-8 h-auto min-h-12 max-w-full rounded-[1.5rem] bg-background px-8 py-2 leading-snug text-foreground whitespace-normal hover:bg-background/90"
            >
              {t('landing.finalCta.cta')}
              <ArrowRight className="ml-1 h-4 w-4 shrink-0" />
            </Button>
          </div>
        </Reveal>
      </div>
    </section>
  );
};
