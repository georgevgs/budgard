import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import Emoji3D from '@/common/components/common/Emoji3D/Emoji3D';
import type { MonthlyReviewItem } from '@/pages/analytics/hooks/useMonthlyReview';

type MonthlyReviewProps = {
  label: string;
  items: MonthlyReviewItem[];
};

// The month in a few plain sentences, in one white panel, with the way into
// the transactions behind them as an underlined ink link.
export const MonthlyReview = ({ label, items }: MonthlyReviewProps) => {
  const { t } = useTranslation();

  return (
    <section
      aria-labelledby="monthly-review-title"
      className="surface-card mt-8 flex items-start gap-4 p-5"
    >
      <Emoji3D emoji="✨" className="size-10" />
      <div className="flex min-w-0 flex-col gap-2">
        <h2 id="monthly-review-title" className="text-base font-[650]">
          {t('analytics.review.title')}
          <span className="sr-only">, {label}</span>
        </h2>
        {items.map((item) => (
          <p
            key={item.id}
            className="text-sm leading-relaxed text-secondary-foreground"
          >
            {item.text}
          </p>
        ))}
        <Link
          to="/activity"
          viewTransition
          className="mt-0.5 self-start rounded-sm text-sm font-semibold text-foreground underline underline-offset-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t('analytics.review.openActivity')}
        </Link>
      </div>
    </section>
  );
};
