import { useRef, useState } from 'react';
import { haptics } from '@/constants/haptics';

type Params = {
  // Revealed by dragging the row leftwards.
  onReveal?: () => void;
  isEnabled?: boolean;
  /** How far the row slides, the width of whatever it reveals. */
  actionWidth?: number;
};

// How far the row slides to expose the actions behind it: one 52px round
// button, or two with 8px between them, plus room either side.
export const SWIPE_SINGLE_WIDTH = 68;
export const SWIPE_DOUBLE_WIDTH = 124;
// Past this share of the width the row snaps open on release; short of it,
// it springs shut.
const OPEN_SHARE = 0.45;
// A drag has to be clearly horizontal before it takes over, or every attempt
// to scroll the list would drag a row sideways instead.
const DIRECTION_LOCK_PX = 10;

export type SwipeActions = {
  offset: number;
  isOpen: boolean;
  isDragging: boolean;
  close: () => void;
  handlers: {
    onTouchStart: (event: React.TouchEvent) => void;
    onTouchMove: (event: React.TouchEvent) => void;
    onTouchEnd: () => void;
    onTouchCancel: () => void;
  };
};

/**
 * Swipe a row left to reveal its actions. Reveal-then-tap rather than
 * swipe-to-act: the action behind these rows is destructive, and a gesture
 * that deletes the moment your thumb leaves the glass will eventually delete
 * something you meant to scroll past.
 */
export const useSwipeActions = ({
  isEnabled = true,
  actionWidth = SWIPE_SINGLE_WIDTH,
}: Params = {}): SwipeActions => {
  const [offset, setOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const start = useRef({ x: 0, y: 0 });
  const axis = useRef<'none' | 'horizontal' | 'vertical'>('none');
  const openedAt = useRef(0);
  const isTracking = useRef(false);

  const cancelSwipe = () => {
    if (!isTracking.current) {
      return;
    }
    isTracking.current = false;
    axis.current = 'none';
    setIsDragging(false);
    setOffset(openedAt.current);
  };

  const handlers = {
    onTouchStart: (event: React.TouchEvent) => {
      if (!isEnabled) {
        return;
      }
      if (event.touches.length !== 1) {
        cancelSwipe();

        return;
      }
      const touch = event.touches[0];
      isTracking.current = true;
      start.current = { x: touch.clientX, y: touch.clientY };
      axis.current = 'none';
      openedAt.current = offset;
    },

    onTouchMove: (event: React.TouchEvent) => {
      if (!isEnabled || !isTracking.current) {
        return;
      }
      if (event.touches.length !== 1) {
        cancelSwipe();

        return;
      }
      const touch = event.touches[0];
      const dx = touch.clientX - start.current.x;
      const dy = touch.clientY - start.current.y;

      // Decide once which gesture this is, then stay with that decision — a
      // row that keeps re-testing jitters between scrolling and sliding.
      if (axis.current === 'none') {
        if (Math.abs(dy) > DIRECTION_LOCK_PX && Math.abs(dy) > Math.abs(dx)) {
          axis.current = 'vertical';

          return;
        }
        if (Math.abs(dx) > DIRECTION_LOCK_PX) {
          axis.current = 'horizontal';
          setIsDragging(true);
        } else {
          return;
        }
      }
      if (axis.current === 'vertical') {
        return;
      }

      setOffset(clampOffset(openedAt.current + dx, actionWidth));
    },

    onTouchEnd: () => {
      if (!isTracking.current) {
        return;
      }
      isTracking.current = false;
      if (axis.current !== 'horizontal') {
        axis.current = 'none';

        return;
      }
      axis.current = 'none';
      setIsDragging(false);
      setOffset((current) => settle(current, actionWidth));
    },

    // A browser can cancel a touch when the OS takes over the gesture. Return
    // to where the row started instead of leaving a half-revealed surface with
    // transitions disabled.
    onTouchCancel: cancelSwipe,
  };

  return {
    offset,
    isOpen: offset <= -actionWidth * OPEN_SHARE,
    isDragging,
    close: () => setOffset(0),
    handlers,
  };
};

// Left travel stops at the width of the action. Rightward drag past the
// closed position does nothing — there is nothing revealed on that side.
const clampOffset = (value: number, actionWidth: number): number => {
  if (value > 0) {
    return 0;
  } else {
    return Math.max(value, -actionWidth);
  }
};

const settle = (current: number, actionWidth: number): number => {
  if (current <= -actionWidth * OPEN_SHARE) {
    haptics.light();

    return -actionWidth;
  } else {
    return 0;
  }
};
