import type { FundingDraft, PlanFunding } from '@/types/BudgetPlan';

export type FundingKey = Pick<FundingDraft, 'allocation_id' | 'month'>;

type PendingFunding = {
  // The newest write to this transfer.
  ticket: object;
  // What the server holds, null when it is not marked as moved.
  stored: PlanFunding | null;
};

// A tick and an untick of one transfer can overlap on a slow connection. Writes
// are sent one after the other, and only the newest one decides what is shown.
export const createFundingQueue = () => {
  const pending = new Map<string, PendingFunding>();
  const tail: { current: Promise<unknown> } = { current: Promise.resolve() };

  return {
    start: (ticket: object, keys: FundingKey[], shown: PlanFunding[]) =>
      keys.forEach((key) => {
        const earlier = pending.get(idOf(key));
        if (undefined === earlier) {
          const stored = findFundingOrNull(shown, key);
          pending.set(idOf(key), { ticket, stored });
        } else {
          pending.set(idOf(key), { ticket, stored: earlier.stored });
        }
      }),

    // A write that failed must not hold back the next one.
    enqueue: <T>(write: () => Promise<T>): Promise<T> => {
      const answer = tail.current.then(write);
      tail.current = answer.catch(() => undefined);

      return answer;
    },

    confirm: (keys: FundingKey[], saved: PlanFunding[]) =>
      keys.forEach((key) => {
        const write = pending.get(idOf(key));
        if (undefined !== write) {
          write.stored = findFundingOrNull(saved, key);
        }
      }),

    // The transfers this write still decides, and what the server holds.
    settle: (ticket: object, keys: FundingKey[]) => {
      const own = keys.filter(
        (key) => ticket === ticketOrNull(pending.get(idOf(key))),
      );
      const rows = own
        .map((key) => storedOrNull(pending.get(idOf(key))))
        .filter((row) => null !== row);
      own.forEach((key) => pending.delete(idOf(key)));

      return { keys: own, rows };
    },
  };
};

export const isSameFunding = (left: FundingKey, right: FundingKey): boolean =>
  left.allocation_id === right.allocation_id && left.month === right.month;

const idOf = (key: FundingKey): string => `${key.allocation_id}|${key.month}`;

const findFundingOrNull = (
  rows: PlanFunding[],
  key: FundingKey,
): PlanFunding | null => rows.find((row) => isSameFunding(row, key)) ?? null;

const ticketOrNull = (write: PendingFunding | undefined): object | null => {
  if (undefined === write) {
    return null;
  } else {
    return write.ticket;
  }
};

const storedOrNull = (
  write: PendingFunding | undefined,
): PlanFunding | null => {
  if (undefined === write) {
    return null;
  } else {
    return write.stored;
  }
};
