import { useTranslation } from 'react-i18next';
import ChevronLeft from 'lucide-react/dist/esm/icons/chevron-left';
import ChevronRight from 'lucide-react/dist/esm/icons/chevron-right';
import {
  format,
  addMonths,
  parseISO,
  subMonths,
  setMonth,
  setYear,
} from 'date-fns';
import { Button } from '@/common/ui/button';
import { Popover, PopoverTrigger } from '@/common/ui/popover';
import { MonthYearPickerContent } from '@/common/components/common/MonthYearPickerContent';
import { useDateLocale } from '@/common/hooks/useDateLocale';
import type { ActivityPeriod } from '@/pages/activity/hooks/useActivityFeed';

type ActivityMonthStepperProps = {
  period: ActivityPeriod;
  selectedMonth: string;
  onMonthChange: (month: string) => void;
};

// The detail control for one period option, so it only appears while that
// option is chosen. Showing it under "last 30 days" would imply the month
// still narrows the range, which it does not. The month names the figures
// under it and opens a picker, the two grey steppers on the right move it a
// month at a time.
export const ActivityMonthStepper = ({
  period,
  selectedMonth,
  onMonthChange,
}: ActivityMonthStepperProps) => {
  const { t } = useTranslation();
  const dateLocale = useDateLocale();
  const selectedDate = parseISO(`${selectedMonth}-01`);

  if (period !== 'month') {
    return null;
  }

  const handleMonthChange = (direction: 'prev' | 'next') => {
    let newDate = subMonths(selectedDate, 1);
    if (direction === 'next') {
      newDate = addMonths(selectedDate, 1);
    }

    onMonthChange(format(newDate, 'yyyy-MM'));
  };

  const handleMonthSelect = (month: number) => {
    onMonthChange(format(setMonth(selectedDate, month), 'yyyy-MM'));
  };

  const handleYearChange = (direction: 'prev' | 'next') => {
    let offset = -1;
    if (direction === 'next') {
      offset = 1;
    }

    onMonthChange(
      format(
        setYear(selectedDate, selectedDate.getFullYear() + offset),
        'yyyy-MM',
      ),
    );
  };

  const monthLabel = format(selectedDate, 'LLLL yyyy', { locale: dateLocale });

  return (
    <div className="flex items-center justify-between gap-2">
      <Popover>
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            className="-ml-2 h-auto min-h-11 min-w-0 rounded-full px-2 text-left text-[0.9375rem] leading-snug font-[650] whitespace-normal"
            aria-label={t('navigation.selectMonth', {
              month: monthLabel,
            })}
          >
            {monthLabel}
          </Button>
        </PopoverTrigger>
        <MonthYearPickerContent
          selectedDate={selectedDate}
          dateLocale={dateLocale}
          onYearChange={handleYearChange}
          onMonthSelect={handleMonthSelect}
        />
      </Popover>

      <div className="flex shrink-0 gap-1">
        <Button
          variant="secondary"
          size="icon"
          onClick={() => handleMonthChange('prev')}
          className="size-11 rounded-full"
          aria-label={t('navigation.previousMonth')}
        >
          <ChevronLeft className="size-4.5" />
        </Button>
        <Button
          variant="secondary"
          size="icon"
          onClick={() => handleMonthChange('next')}
          className="size-11 rounded-full"
          aria-label={t('navigation.nextMonth')}
        >
          <ChevronRight className="size-4.5" />
        </Button>
      </div>
    </div>
  );
};
