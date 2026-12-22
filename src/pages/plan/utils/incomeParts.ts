import type { PlanGroup, PlanGroupId } from '@/pages/plan/utils/planGroups';

export const PART_FILLS: Record<PlanGroupId, string> = {
  bills: 'bg-foreground',
  spending: 'bg-foreground/55',
  savings: 'bg-foreground/28',
};

const PARTS: readonly PlanGroupId[] = ['bills', 'spending', 'savings'];

// The bar goes from what cannot change to what can, not in screen order.
export const listParts = (
  groups: PlanGroup[],
): { id: PlanGroupId; planned: number }[] =>
  PARTS.map((id) => ({
    id,
    planned: groups
      .filter((group) => id === group.id)
      .reduce((total, group) => total + group.planned, 0),
  }));
