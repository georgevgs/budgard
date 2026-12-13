import type { ReactNode } from 'react';

type SectionTone = 'default' | 'muted';

type SectionShellProps = {
  id?: string;
  tone: SectionTone;
  children: ReactNode;
};

export const SectionShell = ({ id, tone, children }: SectionShellProps) => {
  return (
    <section id={id} className={toneClass(tone)}>
      <div className="landing-gutter mx-auto max-w-6xl py-20 sm:py-28">
        {children}
      </div>
    </section>
  );
};
const toneClass = (tone: SectionTone) => {
  // The app's rule is its separation. A full-width grey band made the landing
  // page alternate surfaces even though the product deliberately keeps page
  // and card the same colour. Paired rules preserve the reading rhythm without
  // introducing an ambient fill.
  if (tone === 'muted') {
    return 'border-y border-border/40 bg-background';
  }

  return 'bg-background';
};
