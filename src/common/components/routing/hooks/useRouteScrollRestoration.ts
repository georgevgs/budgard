import { useLayoutEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * Gives each app route its own window scroll position. The main tabs stay
 * mounted to preserve filters and form state, so their scroll position should
 * behave the same way instead of leaking from whichever tab was open before.
 */
export const useRouteScrollRestoration = (): void => {
  const { pathname, state } = useLocation();
  const isFromTop = isFromTopState(state);
  const positions = useRef(new Map<string, number>());

  useLayoutEffect(() => {
    const routePositions = positions.current;
    const savedPosition = startPosition(
      isFromTop,
      routePositions.get(pathname),
    );
    let lastPosition = savedPosition;
    window.scrollTo(0, savedPosition);

    // Capture while the route is visible. Reading scrollY during cleanup can
    // force layout after its tab has been hidden and save a clamped position.
    const rememberScroll = () => {
      lastPosition = Math.max(0, window.scrollY);
    };
    window.addEventListener('scroll', rememberScroll, { passive: true });

    return () => {
      window.removeEventListener('scroll', rememberScroll);
      routePositions.set(pathname, lastPosition);
    };
  }, [pathname, isFromTop]);
};

// Passed as the state of a navigation that shows a route's new content, where
// the old position means nothing.
export const FROM_TOP = { isFromTop: true };

const isFromTopState = (state: unknown): boolean =>
  'object' === typeof state &&
  null !== state &&
  'isFromTop' in state &&
  true === state.isFromTop;

const startPosition = (
  isFromTop: boolean,
  saved: number | undefined,
): number => {
  if (isFromTop) {
    return 0;
  } else {
    return saved ?? 0;
  }
};
