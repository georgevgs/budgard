import { useTranslation } from 'react-i18next';
import ArrowRight from 'lucide-react/dist/esm/icons/arrow-right';
import Check from 'lucide-react/dist/esm/icons/check';
import Emoji3D from '@/common/components/common/Emoji3D/Emoji3D';
import ObjectTile from '@/common/components/common/ObjectTile/ObjectTile';
import { SectionShell } from '@/pages/landing/components/SectionShell';
import { EyebrowLabel } from '@/pages/landing/components/EyebrowLabel';
import { Reveal } from '@/pages/landing/components/Reveal';
import { TileLabel } from '@/common/components/bento';

// The one feature that demonstrates itself in a single frame: receipt on the
// left, the expense it becomes on the right.
export const Scan = () => {
  const { t } = useTranslation();

  return (
    <SectionShell tone="default">
      <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-2 lg:gap-20">
        <Reveal>
          <EyebrowLabel>{t('landing.scan.eyebrow')}</EyebrowLabel>
          <h2 className="type-heading mt-3 text-3xl leading-[1.08] sm:text-4xl md:text-5xl">
            {t('landing.scan.heading')}
          </h2>
          <p className="mt-5 max-w-md text-base leading-relaxed text-muted-foreground">
            {t('landing.scan.body')}
          </p>
          <ul className="mt-6 flex flex-col gap-3 text-sm text-secondary-foreground">
            {SCAN_POINTS.map((point) => (
              <li key={point} className="flex items-start gap-2.5">
                <Check
                  aria-hidden="true"
                  className="mt-0.5 h-4 w-4 shrink-0 text-foreground"
                />
                <span>{t(`landing.scan.${point}`)}</span>
              </li>
            ))}
          </ul>
        </Reveal>
        <Reveal delay={120}>
          <div className="mx-auto grid max-w-md grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 sm:gap-4 lg:max-w-none">
            <ReceiptCard />
            <ArrowRight
              aria-hidden="true"
              className="h-5 w-5 text-foreground/60"
            />
            <ExpenseCard />
          </div>
        </Reveal>
      </div>
    </SectionShell>
  );
};

const SCAN_POINTS = ['point1', 'point2', 'point3'];

const ReceiptCard = () => {
  const { t } = useTranslation();

  return (
    <div className="tile flex flex-col gap-3 p-2.5 pb-4">
      <span className="object-tile flex h-28 items-center justify-center rounded-[1rem]">
        <Emoji3D
          emoji="🧾"
          className="size-16 -rotate-6 drop-shadow-[0_10px_14px_hsl(0_0%_0%/0.16)]"
        />
      </span>
      <span className="flex flex-col gap-1 px-1.5">
        <TileLabel>{t('landing.scan.receiptLabel')}</TileLabel>
        <span className="flex flex-wrap items-baseline justify-between gap-x-2 text-sm">
          <span className="min-w-0 font-medium">
            {t('landing.scan.receiptTotal')}
          </span>
          <span className="type-figure-sm text-sm">€24.80</span>
        </span>
      </span>
    </div>
  );
};

const ExpenseCard = () => {
  const { t } = useTranslation();

  return (
    <div className="tile flex flex-col gap-3 p-4">
      <TileLabel>{t('landing.scan.resultLabel')}</TileLabel>
      <ObjectTile emoji="🍔" className="h-11 w-11" />
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-sm font-semibold">
          {t('landing.scan.merchant')}
        </span>
        <span className="text-xs text-muted-foreground">
          {t('landing.scan.category')} · {t('landing.scan.resultDate')}
        </span>
      </span>
      <span className="type-figure text-[22px]">€24.80</span>
    </div>
  );
};
