type ChoiceChipsProps = {
  label: string;
  options: { id: string; name: string }[];
  selected: string[];
  onToggle: (id: string) => void;
};

const ChoiceChips = ({
  label,
  options,
  selected,
  onToggle,
}: ChoiceChipsProps) => {
  return (
    <div role="group" aria-label={label}>
      <p className="text-sm font-medium">{label}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={selected.includes(option.id)}
            data-active={selected.includes(option.id)}
            onClick={() => onToggle(option.id)}
            className="min-h-11 max-w-full rounded-[1.375rem] bg-secondary px-4 py-2 text-left text-sm font-medium text-secondary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[active=true]:bg-primary data-[active=true]:text-base data-[active=true]:font-[650] data-[active=true]:text-primary-foreground"
          >
            {option.name}
          </button>
        ))}
      </div>
    </div>
  );
};

export default ChoiceChips;
