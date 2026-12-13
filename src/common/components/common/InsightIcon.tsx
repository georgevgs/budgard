import { cn } from '@/constants/utils';
import type { LucideIcon } from 'lucide-react';

type InsightIconProps = {
  icon: LucideIcon;
  className?: string;
};

// Every insight uses the same foreground SVG treatment. The sentence carries
// the meaning; changing glyph colour by variant made the same insight look
// different between Today and Trends.
export const InsightIcon = ({ icon: Icon, className }: InsightIconProps) => {
  return (
    <Icon
      className={cn('shrink-0 text-foreground', className)}
      aria-hidden="true"
    />
  );
};
