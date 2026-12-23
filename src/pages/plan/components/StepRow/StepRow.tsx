type StepRowProps = { name: string; note: string; amount: string };

const StepRow = ({ name, note, amount }: StepRowProps) => {
  return (
    <li className="flex flex-wrap items-center gap-x-3 py-2.5">
      <span className="min-w-0 flex-[1_1_7rem]">
        <span className="block text-[0.9375rem] font-semibold">{name}</span>
        <span className="block text-xs text-muted-foreground">{note}</span>
      </span>
      <span className="ml-auto max-w-full text-right font-[650] tabular-nums">
        {amount}
      </span>
    </li>
  );
};

export default StepRow;
