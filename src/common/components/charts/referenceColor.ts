import type { ReferenceMarker } from '@/common/components/charts/chartTypes';

// The line in the plot and its entry in the legend are one mark, so they read
// their colour from one place.
export const referenceColor = (
  reference: ReferenceMarker | undefined,
): string => {
  if (undefined !== reference && undefined !== reference.color) {
    return `hsl(var(${reference.color}))`;
  } else {
    return 'hsl(var(--warning))';
  }
};
