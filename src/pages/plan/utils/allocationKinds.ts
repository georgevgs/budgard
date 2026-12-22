import type { AllocationKind } from '@/types/BudgetPlan';

export const KIND_ICONS: Record<AllocationKind, string> = {
  flexible: '🛒',
  fixed: '🏠',
  reserve: '🗓️',
  investment: '📈',
  goal: '💰',
};

export const ICON_CHOICES: readonly string[] = [
  '🛒',
  '🏠',
  '🗓️',
  '📈',
  '💰',
  '🚗',
  '✈️',
  '🍔',
  '💊',
  '🎁',
  '🎬',
  '🐾',
  '👶',
  '🛡️',
];
