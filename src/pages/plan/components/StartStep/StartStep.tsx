import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/common/components/common/PageHeader';
import { Button } from '@/common/ui/button';
import { cn } from '@/constants/utils';

export type StartAction = {
  label: string;
  isDisabled: boolean;
  onSelect: () => void;
};

type StartStepProps = {
  /** 1 to 3, the result comes after the last one. */
  number: number;
  title: string;
  note: string;
  next: StartAction;
  back: StartAction;
  children: ReactNode;
};

// One question of the setup, with the way on and the way back under it.
const StartStep = ({
  number,
  title,
  note,
  next,
  back,
  children,
}: StartStepProps) => {
  return (
    <div ref={focusOnMount} tabIndex={-1} className="outline-none">
      <PageHeader title={title} />
      <Progress number={number} />
      <p className="mt-4 text-sm text-muted-foreground">{note}</p>
      <section className="surface-card mt-5 rounded-[2rem] p-6">
        {children}
      </section>
      <Button
        type="button"
        disabled={next.isDisabled}
        onClick={next.onSelect}
        className={cn(ACTION, 'mt-6')}
      >
        {next.label}
      </Button>
      <Button
        type="button"
        variant="ghost"
        disabled={back.isDisabled}
        onClick={back.onSelect}
        className={cn(ACTION, 'mt-1')}
      >
        {back.label}
      </Button>
    </div>
  );
};

export default StartStep;

const ACTION =
  'h-auto min-h-13 w-full rounded-[1.625rem] py-2 text-center text-base font-[650] whitespace-normal';

const STEPS = [1, 2, 3];

// A new question is read out and starts at the top of the screen.
const focusOnMount = (step: HTMLDivElement | null) => {
  if (null !== step) {
    step.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
};

const Progress = ({ number }: { number: number }) => {
  const { t } = useTranslation();

  if (STEPS.includes(number)) {
    return (
      <div className="mt-5">
        <div aria-hidden="true" className="flex gap-1.5">
          {STEPS.map((step) => (
            <span
              key={step}
              className={cn('h-1.5 flex-1 rounded-full', fillOf(step, number))}
            />
          ))}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          {t('fullPlan.start.step', { number, count: STEPS.length })}
        </p>
      </div>
    );
  } else {
    return null;
  }
};

const fillOf = (step: number, current: number): string => {
  if (step <= current) {
    return 'bg-foreground';
  } else {
    return 'bg-foreground/15';
  }
};
