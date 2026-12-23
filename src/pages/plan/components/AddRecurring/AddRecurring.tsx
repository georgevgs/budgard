import { useState } from 'react';
import Plus from 'lucide-react/dist/esm/icons/plus';
import { useCategoriesData } from '@/common/contexts/DataContext';
import { Button } from '@/common/ui/button';
import { Dialog, DialogContent } from '@/common/ui/dialog';
import { RecurringExpenseForm } from '@/pages/recurring/components/RecurringExpenseForm';
import {
  useRecurringActions,
  type RecurringMode,
} from '@/pages/recurring/hooks/useRecurringActions';

type AddRecurringProps = {
  mode: RecurringMode;
  label: string;
};

// Adds a bill or an income without leaving the setup.
const AddRecurring = ({ mode, label }: AddRecurringProps) => {
  const [isOpen, setOpen] = useState(false);
  const { expenseCategories, incomeCategories } = useCategoriesData();
  const { handleSubmit } = useRecurringActions({
    mode,
    selectedExpense: undefined,
    onDone: () => setOpen(false),
  });
  const categories = { expense: expenseCategories, income: incomeCategories };

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        onClick={() => setOpen(true)}
        className="mt-3 h-auto min-h-11 rounded-[1.375rem] px-4 py-2 whitespace-normal"
      >
        <Plus className="size-4 shrink-0" aria-hidden="true" />
        {label}
      </Button>
      <Dialog open={isOpen} onOpenChange={setOpen}>
        <DialogContent
          className="gap-0 p-0 sm:max-w-[480px]"
          onOpenChange={setOpen}
        >
          <RecurringExpenseForm
            categories={categories[mode]}
            type={mode}
            onSubmit={handleSubmit}
            onClose={() => setOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </>
  );
};

export default AddRecurring;
