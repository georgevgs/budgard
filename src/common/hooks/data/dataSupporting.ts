import { dataService } from '@/common/api/dataService';
import type { DataSession } from '@/common/hooks/data/dataSession';

// These features can arrive after Today has painted. They still start beside
// the essential request group, but none of them holds the first answer behind
// its own network round trip.
export const fetchSupportingData = async (
  session: DataSession,
  signal: AbortSignal,
): Promise<void> => {
  const [tags, categoryBudgets] = await Promise.all([
    dataService.getTags(session.userId, signal),
    dataService.getCategoryBudgets(session.userId, signal),
  ]);
  signal.throwIfAborted();
  session.setters.setTags(tags);
  session.setters.setCategoryBudgets(categoryBudgets);
};
