import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Label } from '@/common/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/common/ui/select';
import { NO_LINK, type PlanLinks } from '@/constants/planLinks';
import type { PlanBooks } from '@/types/BudgetPlan';

type PlanLinkFieldsProps = {
  books: PlanBooks;
  links: PlanLinks;
  onChange: (links: PlanLinks) => void;
};

// Which allocation pays and which account it leaves from. Left alone, the
// category decides.
const PlanLinkFields = ({ books, links, onChange }: PlanLinkFieldsProps) => {
  const { t } = useTranslation();

  return (
    <>
      <LinkSelect
        label={t('fullPlan.links.allocation')}
        emptyLabel={t('fullPlan.links.byCategory')}
        value={links.allocation_id}
        options={books.allocations.filter(
          (allocation) =>
            false === allocation.is_archived ||
            links.allocation_id === allocation.id,
        )}
        onChange={(id) => onChange({ ...links, allocation_id: id })}
      />
      <SourceSelect
        isVisible={0 < books.sources.length}
        books={books}
        links={links}
        onChange={onChange}
      />
    </>
  );
};

export default PlanLinkFields;

const SourceSelect = ({
  isVisible,
  books,
  links,
  onChange,
}: PlanLinkFieldsProps & { isVisible: boolean }) => {
  const { t } = useTranslation();

  if (isVisible) {
    return (
      <LinkSelect
        label={t('fullPlan.links.source')}
        emptyLabel={t('fullPlan.form.noSource')}
        value={links.payment_source_id}
        options={books.sources}
        onChange={(id) => onChange({ ...links, payment_source_id: id })}
      />
    );
  } else {
    return null;
  }
};

const LinkSelect = ({
  label,
  emptyLabel,
  value,
  options,
  onChange,
}: {
  label: string;
  emptyLabel: string;
  value: string | null;
  options: { id: string; name: string }[];
  onChange: (id: string | null) => void;
}) => {
  const fieldId = useId();

  return (
    <div className="space-y-2">
      <Label htmlFor={fieldId}>{label}</Label>
      <Select
        value={value ?? NO_LINK}
        onValueChange={(next) => onChange(idOrNull(next))}
      >
        <SelectTrigger id={fieldId}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NO_LINK}>{emptyLabel}</SelectItem>
          {options.map((option) => (
            <SelectItem key={option.id} value={option.id}>
              {option.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
};

const idOrNull = (value: string): string | null => {
  if (NO_LINK === value) {
    return null;
  } else {
    return value;
  }
};
