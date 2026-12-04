import { useTranslation } from 'react-i18next';
import Emoji3D from '@/common/components/common/Emoji3D/Emoji3D';
import ObjectTile from '@/common/components/common/ObjectTile/ObjectTile';
import { EyebrowLabel } from '@/pages/landing/components/EyebrowLabel';
import { Reveal } from '@/pages/landing/components/Reveal';
import { SectionShell } from '@/pages/landing/components/SectionShell';
import { TileLabel } from '@/common/components/bento';

export const FeatureTour = () => {
  const { t } = useTranslation();

  return (
    <SectionShell id="features" tone="muted">
      <Reveal>
        <div className="mx-auto max-w-3xl text-center">
          <EyebrowLabel>{t('landing.features.eyebrow')}</EyebrowLabel>
          <h2 className="mt-3 type-heading text-3xl leading-[1.08] sm:text-4xl md:text-5xl">
            {t('landing.features.heading')}
          </h2>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground">
            {t('landing.features.body')}
          </p>
        </div>
      </Reveal>

      <div
        role="region"
        aria-label={t('landing.features.eyebrow')}
        tabIndex={0}
        className="scrollbar-none -mx-5 mt-12 snap-x snap-mandatory scroll-px-5 overflow-x-auto px-5 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:mx-0 sm:overflow-visible sm:px-0"
      >
        <ul className="flex gap-4 sm:grid sm:grid-cols-2 lg:grid-cols-4">
          {PLACES.map((place, index) => (
            <li
              key={place.key}
              className="w-[min(16rem,80vw)] shrink-0 snap-start sm:w-auto"
            >
              <Reveal delay={80 + index * 70} className="h-full">
                <PlaceCard placeKey={place.key} emoji={place.emoji} />
              </Reveal>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-16 grid grid-cols-1 gap-4 md:grid-cols-3">
        {CAPABILITIES.map((capability, index) => (
          <Reveal key={capability.index} delay={120 + index * 70}>
            <CapabilityGroup
              index={capability.index}
              emojis={capability.emojis}
            />
          </Reveal>
        ))}
      </div>
    </SectionShell>
  );
};

// Each place in the app and the object that stands for it in the app itself.
const PLACES = [
  { key: 'today', emoji: '💰' },
  { key: 'activity', emoji: '🧾' },
  { key: 'plan', emoji: '🗓️' },
  { key: 'trends', emoji: '📊' },
] as const;

// One object per line of each group, in the order of its items.
const CAPABILITIES = [
  { index: 1, emojis: ['💶', '📱', '🗃️'] },
  { index: 2, emojis: ['🔔', '🗓️', '💰'] },
  { index: 3, emojis: ['📈', '📊', '📤'] },
] as const;

// Today's "Coming up" card at full size: the object on a quiet well, then the
// words under it.
const PlaceCard = ({
  placeKey,
  emoji,
}: {
  placeKey: string;
  emoji: string;
}) => {
  const { t } = useTranslation();

  return (
    <div className="tile flex h-full flex-col gap-4 p-2.5 pb-5">
      <span className="object-tile flex h-40 items-center justify-center rounded-[1.25rem]">
        <Emoji3D
          emoji={emoji}
          className="size-22 drop-shadow-[0_12px_16px_hsl(0_0%_0%/0.16)]"
        />
      </span>
      <span className="flex flex-col gap-1.5 px-2.5">
        <TileLabel>{t(`navigation.${placeKey}`)}</TileLabel>
        <span className="type-heading text-lg leading-snug">
          {t(`landing.features.${placeKey}.title`)}
        </span>
        <span className="text-sm leading-relaxed text-muted-foreground">
          {t(`landing.features.${placeKey}.body`)}
        </span>
      </span>
    </div>
  );
};

const CapabilityGroup = ({
  index,
  emojis,
}: {
  index: number;
  emojis: readonly string[];
}) => {
  const { t } = useTranslation();

  return (
    <div className="tile h-full p-5 sm:p-6">
      <TileLabel>{t(`landing.features.capability${index}.eyebrow`)}</TileLabel>
      <h3 className="mt-2 type-heading text-xl">
        {t(`landing.features.capability${index}.title`)}
      </h3>
      <ul className="mt-5 flex flex-col gap-4">
        {emojis.map((emoji, itemIndex) => (
          <li key={emoji} className="flex items-center gap-3.5">
            <ObjectTile emoji={emoji} className="h-11 w-11" />
            <span className="min-w-0 text-sm leading-snug text-secondary-foreground">
              {t(`landing.features.capability${index}.item${itemIndex + 1}`)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
};
