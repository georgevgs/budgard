import { useTranslation } from 'react-i18next';
import X from 'lucide-react/dist/esm/icons/x';
import { Dialog, DialogContent, DialogTitle } from '@/common/ui/dialog';
import { Button } from '@/common/ui/button';
import { AmountKeypad } from '@/common/components/common/AmountKeypad';
import { QuickAddCategories } from '@/common/components/common/QuickAddCategories';
import { QuickAddName } from '@/common/components/common/QuickAddName';
import { QuickAddTemplates } from '@/pages/expenses/components/QuickAddTemplates';
import QuickAddImpact from '@/pages/expenses/components/QuickAddImpact/QuickAddImpact';
import { OnDemandData } from '@/common/components/onDemandData/OnDemandData';
import { QuickReceiptScanAction } from '@/pages/expenses/components/QuickReceiptScanAction';
import { useQuickAddDraft } from '@/common/hooks/useQuickAddDraft';
import { useQuickReceiptScan } from '@/pages/expenses/hooks/useQuickReceiptScan';
import { decideQuickPrefill } from '@/pages/expenses/utils/quickReceiptPrefill';
import type { ParsedReceipt } from '@/pages/expenses/utils/receiptParse';
import { cn, formatCurrency } from '@/constants/utils';
import type { ReceiptOptions } from '@/common/hooks/dataOps/useExpenseOps';
import type { ExpenseWritePayload } from '@/common/api/dataService';
import type { ExpenseTemplate } from '@/types/ExpenseTemplate';

type QuickAddSheetProps = {
  open: boolean;
  onClose: () => void;
  onSubmit: (
    data: ExpenseWritePayload,
    expenseId?: string,
    receiptOptions?: ReceiptOptions,
  ) => void;
  onOpenFullForm: (draft: ExpenseWritePayload, receiptFile?: File) => void;
  onUseTemplate: (template: ExpenseTemplate) => void;
};

// An amount, a name and a category. The full form is behind "More details" for
// the expense that needs a date, a tag or a receipt, so it is not the toll
// every coffee has to pay.
export const QuickAddSheet = ({
  open,
  onClose,
  onSubmit,
  onOpenFullForm,
  onUseTemplate,
}: QuickAddSheetProps) => {
  const { t } = useTranslation();
  const draft = useQuickAddDraft({ isOpen: open, onSubmit, onClose });
  const receiptScan = useQuickReceiptScan({
    isOpen: open,
    onPrefill: (parsed) => fillDraftFromReceipt(parsed, draft),
  });

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent
        className="max-h-[calc(100dvh-env(safe-area-inset-top)-0.5rem)] gap-0 p-0 sm:max-h-[90dvh] sm:max-w-[420px]"
        onOpenChange={onClose}
        onFocusOutside={(event) => event.preventDefault()}
      >
        <div className="flex justify-center pt-2" data-drag-handle>
          <div className="h-1.5 w-12 rounded-full bg-muted-foreground/20" />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-3">
          <DialogTitle className="sr-only">
            {t('expenses.addExpense')}
          </DialogTitle>

          {/* A visible way out on every sheet, beside the receipt scan. */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              aria-label={t('common.close')}
              className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-secondary text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
            <QuickReceiptScanAction scan={receiptScan} />
          </div>

          {/* Only the amount drags the sheet. The strip and the keypad below
              are controls, and arming a dismissal on them is what made the
              category swipe feel like it was fighting back. */}
          <p
            data-draggable-area
            className={cn(
              'mt-2 flex min-w-0 items-center justify-center gap-1 pb-3 type-slab text-[clamp(3rem,19vw,5rem)]',
              amountTone(draft.pad.isEmpty),
            )}
            aria-live="polite"
          >
            <span key={draft.pad.cents} className="amount-pop">
              {formatCurrency(draft.pad.amount, draft.currency)}
            </span>
            <span
              aria-hidden="true"
              className="caret-blink h-[0.8em] w-[3px] shrink-0 rounded-[2px] bg-primary"
            />
          </p>
          <QuickAddImpact amount={draft.pad.amount} currency={draft.currency} />

          <div className="mt-5">
            <QuickAddName
              value={draft.name}
              suggestions={draft.suggestions}
              errorKey={draft.nameErrorKey}
              onChange={draft.setName}
              onSelect={draft.applySuggestion}
            />
          </div>

          <div className="mt-3">
            <QuickAddCategories
              categories={draft.categories}
              selectedId={draft.categoryId}
              onSelect={draft.selectCategory}
            />
          </div>

          <TemplateShortcuts
            isVisible={open}
            onUse={onUseTemplate}
            onClose={onClose}
          />
        </div>

        {/* Pinned with Save. Inside the scroll a shorter phone hid the lower
            rows of digits, and nothing said they were there. */}
        <div className="shrink-0 border-t border-border/50 px-5 pt-2">
          <AmountKeypad pad={draft.pad} />
        </div>

        <QuickAddActions
          draft={draft}
          receiptOptions={receiptScan.receiptOptions}
          onMoreDetails={() =>
            openFullForm(
              draft.toFullForm(),
              receiptScan.receiptFile,
              onOpenFullForm,
            )
          }
        />
      </DialogContent>
    </Dialog>
  );
};

type Draft = ReturnType<typeof useQuickAddDraft>;

const fillDraftFromReceipt = (parsed: ParsedReceipt, draft: Draft): number => {
  const fill = decideQuickPrefill(parsed, {
    isAmountEmpty: draft.pad.isEmpty,
    name: draft.name,
    date: draft.date,
  });
  const filled = [fill.amount, fill.name, fill.date].filter(
    (value) => null !== value,
  );

  if (null !== fill.amount) {
    draft.pad.setAmount(fill.amount);
  }
  if (null !== fill.name) {
    draft.setName(fill.name);
  }
  if (null !== fill.date) {
    draft.setDate(fill.date);
  }

  return filled.length;
};

const TemplateShortcuts = ({
  isVisible,
  onUse,
  onClose,
}: {
  isVisible: boolean;
  onUse: (template: ExpenseTemplate) => void;
  onClose: () => void;
}) => {
  if (isVisible) {
    return (
      <OnDemandData domain="templates">
        <QuickAddTemplates onUse={onUse} onClose={onClose} />
      </OnDemandData>
    );
  } else {
    return null;
  }
};

// Pinned below the scroll and sized in px like the dock, so Save stays on
// screen and on one row when iOS text grows.
const QuickAddActions = ({
  draft,
  receiptOptions,
  onMoreDetails,
}: {
  draft: Draft;
  receiptOptions: ReceiptOptions | undefined;
  onMoreDetails: () => void;
}) => {
  const { t } = useTranslation();

  return (
    <div className="shrink-0 px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
      <QuickAddSaveHint isAmountEmpty={draft.pad.isEmpty} />
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="ghost"
          className="h-[48px] shrink-0 px-[16px] text-[15px] text-muted-foreground"
          onClick={onMoreDetails}
        >
          {t('expenses.quickAdd.moreDetails')}
        </Button>
        <Button
          type="button"
          className="h-[58px] flex-1 rounded-full px-[16px] text-[18px] font-bold disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100"
          disabled={false === draft.canSave}
          onClick={() => draft.submit(receiptOptions)}
        >
          {t('common.save')}
        </Button>
      </div>
    </div>
  );
};

const QuickAddSaveHint = ({ isAmountEmpty }: { isAmountEmpty: boolean }) => {
  const { t } = useTranslation();

  if (isAmountEmpty) {
    return (
      <p className="mb-3 text-center text-xs text-muted-foreground">
        {t('expenses.quickAdd.saveHint')}
      </p>
    );
  } else {
    return null;
  }
};

const openFullForm = (
  draft: ExpenseWritePayload,
  receiptFile: File | null,
  onOpen: (draft: ExpenseWritePayload, receiptFile?: File) => void,
) => {
  if (receiptFile) {
    onOpen(draft, receiptFile);

    return;
  }

  onOpen(draft);
};

// A zero sits back until there is a real number to show, so the sheet opens
// looking like an empty field rather than a €0.00 expense.
const amountTone = (isEmpty: boolean): string => {
  if (isEmpty) {
    return 'text-muted-foreground/40';
  }

  return 'text-foreground';
};
