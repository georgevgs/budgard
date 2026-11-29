import type { ComponentProps } from 'react';
import { cn } from '@/constants/utils';

type GlassIconButtonProps = ComponentProps<'button'> & {
  label: string;
};

// The round glass control in a screen's header: search, filter, a menu. The
// rest of the button props pass through so a Radix trigger can wrap it with
// `asChild` and hand it its ref, state and handlers.
const GlassIconButton = ({
  label,
  className,
  children,
  ...buttonProps
}: GlassIconButtonProps) => {
  return (
    <button
      type="button"
      aria-label={label}
      className={cn(
        'glass-button flex size-11 shrink-0 items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-5',
        className,
      )}
      {...buttonProps}
    >
      {children}
    </button>
  );
};

export default GlassIconButton;
