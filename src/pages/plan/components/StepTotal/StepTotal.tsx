type StepTotalProps = { label: string; amount: string };

// The figure a question ends on, the next one takes off from it.
const StepTotal = ({ label, amount }: StepTotalProps) => {
  return (
    <p
      aria-live="polite"
      className="mt-4 flex flex-wrap items-baseline gap-x-3 border-t border-border pt-4"
    >
      <span className="min-w-0 flex-[1_1_7rem] text-sm font-semibold">
        {label}
      </span>
      <span className="ml-auto max-w-full type-figure whitespace-nowrap">
        {amount}
      </span>
    </p>
  );
};

export default StepTotal;
