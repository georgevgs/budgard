import type { ReactNode } from 'react';
import Split from 'lucide-react/dist/esm/icons/split';
import Trash2 from 'lucide-react/dist/esm/icons/trash-2';
import {
  useSwipeActions,
  SWIPE_DOUBLE_WIDTH,
  SWIPE_SINGLE_WIDTH,
} from '@/pages/activity/hooks/useSwipeActions';
import { prefersReducedMotion } from '@/constants/motion';
import { cn } from '@/constants/utils';

type SwipeableRowProps = {
  children: ReactNode;
  canSplit: boolean;
  splitLabel: string;
  deleteLabel: string;
  onSplit: () => void;
  onDelete: () => void;
};

// Wraps an activity row so it can be pulled aside to reveal its actions: an
// ink Split for an expense that can be split, and a red Delete. The row itself
// stays a link, so tapping it still opens the transaction, the swipe only adds
// a second way in.
//
// Flat rather than its own pill: rows sit straight on the page under their
// day (see ActivityFeed), so this wrapper carries the page colour and no
// radius. It still needs its own stacking context, though, each row's reveal
// is positioned against ITS wrapper, or every row in the group would uncover
// the same one spot.
export const SwipeableRow = ({
  children,
  canSplit,
  splitLabel,
  deleteLabel,
  onSplit,
  onDelete,
}: SwipeableRowProps) => {
  const actionWidth = getActionWidth(canSplit);
  const swipe = useSwipeActions({ actionWidth });
  const tabIndex = tabIndexFor(swipe.isOpen);

  return (
    <div className="relative overflow-hidden">
      <div
        className="absolute inset-y-0 right-0 flex items-center justify-end gap-2 pr-0.5"
        style={{
          width: actionWidth,
          visibility: getActionVisibility(swipe.offset),
        }}
        aria-hidden={ariaHidden(swipe.isOpen)}
      >
        <SwipeAction
          isVisible={canSplit}
          label={splitLabel}
          tabIndex={tabIndex}
          tone="bg-foreground text-background"
          onPress={() => {
            swipe.close();
            onSplit();
          }}
        >
          <Split />
        </SwipeAction>
        <SwipeAction
          isVisible
          label={deleteLabel}
          tabIndex={tabIndex}
          tone="bg-destructive text-destructive-foreground"
          onPress={() => {
            swipe.close();
            onDelete();
          }}
        >
          <Trash2 />
        </SwipeAction>
      </div>

      <div
        {...swipe.handlers}
        className="relative bg-background"
        style={{
          // Vertical travel belongs to page scrolling; horizontal travel is
          // reserved for this row's reveal instead of browser navigation.
          touchAction: 'pan-y pinch-zoom',
          transform: `translateX(${swipe.offset}px)`,
          transition: settleTransition(swipe.isDragging),
        }}
      >
        {children}
      </div>
    </div>
  );
};

// Off the tab order while hidden: a keyboard user reaches Split and Delete on
// the transaction screen, and an invisible tab stop between every two rows
// would make the list unusable with a keyboard.
const SwipeAction = ({
  isVisible,
  label,
  tabIndex,
  tone,
  children,
  onPress,
}: {
  isVisible: boolean;
  label: string;
  tabIndex: number;
  tone: string;
  children: ReactNode;
  onPress: () => void;
}) => {
  if (isVisible) {
    return (
      <button
        type="button"
        onClick={onPress}
        tabIndex={tabIndex}
        aria-label={label}
        className={cn(
          'flex size-13 shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 [&_svg]:size-5',
          tone,
        )}
      >
        {children}
      </button>
    );
  } else {
    return null;
  }
};

const getActionWidth = (canSplit: boolean): number => {
  if (canSplit) {
    return SWIPE_DOUBLE_WIDTH;
  } else {
    return SWIPE_SINGLE_WIDTH;
  }
};

const ariaHidden = (isOpen: boolean): boolean => !isOpen;

// At rest the actions are hidden, or an edge of red bleeds through beside
// every row.
const getActionVisibility = (offset: number): 'hidden' | 'visible' => {
  if (0 === offset) {
    return 'hidden';
  } else {
    return 'visible';
  }
};

const tabIndexFor = (isOpen: boolean): number => {
  if (isOpen) {
    return 0;
  }

  return -1;
};

// Nothing eased while the finger is down; the snap open or shut is the only
// animated part, so it is the only part reduced motion collapses.
const settleTransition = (isDragging: boolean): string => {
  if (isDragging) {
    return 'none';
  }
  if (prefersReducedMotion()) {
    return 'transform 0.01ms';
  }

  return 'transform 0.26s cubic-bezier(0.22, 1, 0.36, 1)';
};
