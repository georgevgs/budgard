import { useWatch, type UseFormReturn } from 'react-hook-form';
import { usePlanBooksOrNull } from '@/common/contexts/DataContext';
import PlanLinkFields from '@/common/components/plan/PlanLinkFields/PlanLinkFields';
import { isPlanActive, linksOf, type PlanLinks } from '@/constants/planLinks';
import type { RecurringExpenseFormData } from '@/pages/recurring/validations';

type RecurringPlanFieldsProps = {
  form: UseFormReturn<RecurringExpenseFormData>;
  isVisible: boolean;
};

const RecurringPlanFields = ({ form, isVisible }: RecurringPlanFieldsProps) => {
  const books = usePlanBooksOrNull();
  const [allocationId, sourceId] = useWatch({
    control: form.control,
    name: ['allocation_id', 'payment_source_id'],
  });

  const handleChange = (links: PlanLinks) => {
    form.setValue('allocation_id', links.allocation_id, { shouldDirty: true });
    form.setValue('payment_source_id', links.payment_source_id, {
      shouldDirty: true,
    });
  };

  if (isVisible && isPlanActive(books)) {
    return (
      <PlanLinkFields
        books={books}
        links={linksOf({
          allocation_id: allocationId,
          payment_source_id: sourceId,
        })}
        onChange={handleChange}
      />
    );
  } else {
    return null;
  }
};

export default RecurringPlanFields;
