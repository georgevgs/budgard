import { format, isSameYear, type Locale } from 'date-fns';

// The year only when it is another one.
export const formatDay = (date: Date, now: Date, locale: Locale): string => {
  if (isSameYear(date, now)) {
    return format(date, 'd MMM', { locale });
  } else {
    return format(date, 'd MMM yyyy', { locale });
  }
};
