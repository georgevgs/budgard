import type { PlanGroup, PlanGroupId } from '@/pages/plan/utils/planGroups';

export type SetAsideId = Exclude<PlanGroupId, 'spending'>;

export const PART_FILLS: Record<SetAsideId, string> = {
  bills: 'bg-foreground',
  savings: 'bg-foreground/40',
};

const PARTS: readonly SetAsideId[] = ['bills', 'savings'];

// What comes off the income before any of it can be spent.
export const listParts = (
  groups: PlanGroup[],
): { id: SetAsideId; planned: number }[] =>
  PARTS.map((id) => ({
    id,
    planned: groups
      .filter((group) => id === group.id)
      .reduce((total, group) => total + group.planned, 0),
  }));
