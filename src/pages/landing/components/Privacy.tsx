import { useTranslation } from 'react-i18next';
import ObjectTile from '@/common/components/common/ObjectTile/ObjectTile';
import { SectionShell } from '@/pages/landing/components/SectionShell';
import { EyebrowLabel } from '@/pages/landing/components/EyebrowLabel';
import { Reveal } from '@/pages/landing/components/Reveal';

export const Privacy = () => {
  const { t } = useTranslation();

  return (
    <SectionShell tone="default">
      <div className="max-w-3xl">
        <Reveal>
          <EyebrowLabel>{t('landing.privacy.eyebrow')}</EyebrowLabel>
          <h2 className="type-heading mt-3 text-3xl leading-[1.08] sm:text-4xl md:text-5xl">
            {t('landing.privacy.heading')}
          </h2>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground">
            {t('landing.privacy.body')}
          </p>
        </Reveal>
      </div>
      <div className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-3">
        {PILLARS.map((pillar, index) => (
          <Reveal key={pillar.index} delay={index * 100}>
            <div className="tile h-full p-6">
              <ObjectTile emoji={pillar.emoji} className="h-14 w-14" />
              <h3 className="type-heading mt-5 text-lg">
                {t(`landing.privacy.pillar${pillar.index}.title`)}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {t(`landing.privacy.pillar${pillar.index}.body`)}
              </p>
            </div>
          </Reveal>
        ))}
      </div>
    </SectionShell>
  );
};

// Hosted in the EU, no ads or profiling, yours to keep.
const PILLARS = [
  { index: 1, emoji: '🌍' },
  { index: 2, emoji: '🛡️' },
  { index: 3, emoji: '🔒' },
];
