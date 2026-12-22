import { format, isSameYear, type Locale } from 'date-fns';

// The year only when it is another one.
export const formatDay = (date: Date, now: Date, locale: Locale): string => {
  if (isSameYear(date, now)) {
    return format(date, 'd LLL', { locale });
  } else {
    return format(date, 'd LLL yyyy', { locale });
  }
};
