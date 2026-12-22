import { cn } from '@/constants/utils';

type ProgressTrackProps = {
  /** 0 to 1, anything outside is clamped. */
  share: number;
  fillClassName: string;
};

// The figures beside it say the same thing in words, so it is hidden from
// assistive tech.
const ProgressTrack = ({ share, fillClassName }: ProgressTrackProps) => {
  return (
    <span
      aria-hidden="true"
      className="block h-1.5 overflow-hidden rounded-full bg-muted"
    >
      <span
        className={cn('block h-full rounded-full', fillClassName)}
        style={{ width: `${Math.min(Math.max(share, 0), 1) * 100}%` }}
      />
    </span>
  );
};

export default ProgressTrack;
