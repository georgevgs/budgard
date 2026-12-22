import type { ReactNode } from 'react';

type SheetFrameProps = {
  children: ReactNode;
  footer: ReactNode;
};

// The inside of a bottom sheet: the handle, a body that scrolls and a footer
// that stays in reach.
const SheetFrame = ({ children, footer }: SheetFrameProps) => {
  return (
    <>
      <div className="flex justify-center pt-3 pb-2 sm:hidden" data-drag-handle>
        <div className="h-1.5 w-12 rounded-full bg-muted-foreground/20" />
      </div>
      <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-6 sm:px-6">
        {children}
      </div>
      <div className="flex shrink-0 flex-wrap gap-3 border-t border-border/50 px-5 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:justify-end sm:px-6">
        {footer}
      </div>
    </>
  );
};

export default SheetFrame;
