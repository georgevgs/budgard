import { useState } from 'react';

// The card menu and the sheets it opens are never on screen together, so they
// share one state. Kind names the sheets a card can open.
type MenuOverlay<Kind extends string> = 'none' | 'menu' | Kind;

export const useMenuOverlay = <Kind extends string>() => {
  const [overlay, setOverlay] = useState<MenuOverlay<Kind>>('none');

  const handOffFromMenu = (next: () => void) => {
    blurActiveElement();
    setOverlay('none');
    setTimeout(next, 0);
  };

  const handleMenuOpenChange = (isOpen: boolean) => {
    if (isOpen) {
      setOverlay('menu');
    } else {
      setOverlay((current) => leaveMenu(current));
    }
  };

  const handOffToOverlay = (kind: Kind) => {
    handOffFromMenu(() => setOverlay(kind));
  };

  const handOffToAction = (action: () => void) => {
    handOffFromMenu(action);
  };

  const showOverlay = (kind: Kind) => {
    setOverlay(kind);
  };

  const closeOverlay = () => {
    setOverlay('none');
  };

  return {
    overlay,
    handleMenuOpenChange,
    handOffToOverlay,
    handOffToAction,
    showOverlay,
    closeOverlay,
  };
};

const blurActiveElement = () => {
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
};

// Radix reports the menu closing after an item ran. Only the menu itself may
// be closed by that report, a sheet an item already opened must stay.
const leaveMenu = <Kind extends string>(
  current: MenuOverlay<Kind>,
): MenuOverlay<Kind> => {
  if ('menu' === current) {
    return 'none';
  } else {
    return current;
  }
};
