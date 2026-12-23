import { useTranslation } from 'react-i18next';
import Loader2 from 'lucide-react/dist/esm/icons/loader-2';
import FolderOpen from 'lucide-react/dist/esm/icons/folder-open';
import X from 'lucide-react/dist/esm/icons/x';
import CategoryIcon from '@/common/components/common/CategoryIcon/CategoryIcon';
import { Button } from '@/common/ui/button';
import { Input } from '@/common/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/common/ui/dialog';
import { formatCurrency } from '@/constants/utils';
import { getCurrencySymbol } from '@/constants/currencies';
import {
  useCategoryBudgetDrafts,
  type CategoryBudgetTotals,
} from '@/pages/plan/hooks/useCategoryBudgetDrafts';
import type { Category } from '@/types/Category';

type CategoryBudgetsManagerProps = {
  isOpen: boolean;
  onClose: () => void;
};

export const CategoryBudgetsManager = ({
  isOpen,
  onClose,
}: CategoryBudgetsManagerProps) => {
  const { t } = useTranslation();
  const manager = useCategoryBudgetDrafts(isOpen, onClose);
  const hasError = null !== manager.error && '' !== manager.error;

  const handleOpenChange = (open: boolean) => {
    if (false === open) {
      onClose();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogContent
        className="sm:max-w-[480px] p-0 gap-0 max-h-[90dvh] flex flex-col"
        onOpenChange={handleOpenChange}
      >
        <div
          className="flex justify-center pt-3 pb-2 sm:hidden shrink-0"
          data-drag-handle
        >
          <div className="w-12 h-1.5 bg-muted-foreground/20 rounded-full" />
        </div>

        <div className="shrink-0 px-5 pb-5 pt-2 sm:px-6 sm:pt-6">
          <DialogHeader className="sm:pr-10" data-draggable-area>
            <DialogTitle className="text-xl">
              {t('budget.categoryBudgets.title')}
            </DialogTitle>
            <DialogDescription>
              {t('budget.categoryBudgets.description')}
            </DialogDescription>
          </DialogHeader>
        </div>

        <TotalsBar
          isVisible={0 < manager.totals.total}
          totals={manager.totals}
          monthlyBudget={manager.monthlyBudget}
          currency={manager.defaultCurrency}
        />

        <FillFromRecentSpending
          isVisible={manager.canFillFromRecentSpending}
          isSaving={manager.isSaving}
          onFill={manager.fillFromRecentSpending}
        />

        <div
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-2 sm:px-6"
          style={{ touchAction: 'pan-y' }}
        >
          <CategoryRows
            categories={manager.sortedCategories}
            drafts={manager.drafts}
            currency={manager.defaultCurrency}
            isSaving={manager.isSaving}
            onUpdateDraft={manager.updateDraft}
            onClearDraft={manager.clearDraft}
          />
        </div>

        <ErrorMessage isVisible={hasError} message={manager.error} />

        <div className="flex shrink-0 flex-wrap gap-3 border-t border-border/50 px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 sm:justify-end sm:px-6 sm:pb-4">
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={manager.isSaving}
            className={SHEET_BUTTON}
          >
            {t('common.cancel')}
          </Button>
          <Button
            type="button"
            onClick={manager.handleSave}
            disabled={manager.isSaving}
            className={SHEET_BUTTON}
          >
            <SaveContent isSaving={manager.isSaving} />
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

const SHEET_BUTTON =
  'h-auto min-h-12 min-w-fit flex-[1_1_8rem] rounded-[1.5rem] py-2 leading-snug whitespace-normal sm:min-h-10 sm:flex-none';

const TotalsBar = ({
  isVisible,
  totals,
  monthlyBudget,
  currency,
}: {
  isVisible: boolean;
  totals: CategoryBudgetTotals;
  monthlyBudget: number | null;
  currency: string;
}) => {
  const { t } = useTranslation();
  const isOverGlobal =
    null !== monthlyBudget && monthlyBudget < totals.allocated;

  if (isVisible) {
    return (
      <div className="shrink-0 px-5 pb-2 sm:px-6">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            {t('budget.categoryBudgets.allocated', {
              count: totals.withCap,
              total: totals.total,
            })}
          </span>
          <span className={pickAllocatedClass(isOverGlobal)}>
            {formatCurrency(totals.allocated, currency)}
            <GlobalBudgetReference
              monthlyBudget={monthlyBudget}
              currency={currency}
            />
          </span>
        </div>
        <OverBudgetWarning isVisible={isOverGlobal} />
      </div>
    );
  } else {
    return null;
  }
};

const FillFromRecentSpending = ({
  isVisible,
  isSaving,
  onFill,
}: {
  isVisible: boolean;
  isSaving: boolean;
  onFill: () => void;
}) => {
  const { t } = useTranslation();

  if (isVisible) {
    return (
      <div className="shrink-0 px-5 pb-2 sm:px-6">
        <Button
          type="button"
          variant="secondary"
          onClick={onFill}
          disabled={isSaving}
          className="h-auto min-h-11 w-full rounded-[1.375rem] whitespace-normal py-2 leading-snug"
        >
          {t('budget.categoryBudgets.fillFromRecent')}
        </Button>
        <p className="mt-1 text-xs text-muted-foreground">
          {t('budget.categoryBudgets.fillFromRecentHelp')}
        </p>
      </div>
    );
  } else {
    return null;
  }
};

const GlobalBudgetReference = ({
  monthlyBudget,
  currency,
}: {
  monthlyBudget: number | null;
  currency: string;
}) => {
  if (null !== monthlyBudget) {
    return (
      <span className="text-muted-foreground">
        {' '}
        / {formatCurrency(monthlyBudget, currency)}
      </span>
    );
  } else {
    return null;
  }
};

const OverBudgetWarning = ({ isVisible }: { isVisible: boolean }) => {
  const { t } = useTranslation();

  if (isVisible) {
    return (
      <p className="text-xs text-destructive-ink mt-1">
        {t('budget.categoryBudgets.overGlobal')}
      </p>
    );
  } else {
    return null;
  }
};

const CategoryRows = ({
  categories,
  drafts,
  currency,
  isSaving,
  onUpdateDraft,
  onClearDraft,
}: {
  categories: Category[];
  drafts: Record<string, string>;
  currency: string;
  isSaving: boolean;
  onUpdateDraft: (categoryId: string, raw: string) => void;
  onClearDraft: (categoryId: string) => void;
}) => {
  if (0 === categories.length) {
    return <EmptyState />;
  } else {
    return (
      <div className="divide-y divide-border/30">
        {categories.map((category) => (
          <CategoryRow
            key={category.id}
            category={category}
            draft={drafts[category.id] ?? ''}
            currency={currency}
            isSaving={isSaving}
            onUpdateDraft={onUpdateDraft}
            onClearDraft={onClearDraft}
          />
        ))}
      </div>
    );
  }
};

const CategoryRow = ({
  category,
  draft,
  currency,
  isSaving,
  onUpdateDraft,
  onClearDraft,
}: {
  category: Category;
  draft: string;
  currency: string;
  isSaving: boolean;
  onUpdateDraft: (categoryId: string, raw: string) => void;
  onClearDraft: (categoryId: string) => void;
}) => {
  const { t } = useTranslation();

  return (
    <div className="flex items-center gap-3 py-2.5">
      <span className="object-tile flex h-7 w-7 shrink-0 items-center justify-center rounded-[32%]">
        <CategoryIcon category={category} className="h-[68%] w-[68%]" />
      </span>
      <span className="flex-1 text-sm font-medium truncate min-w-0">
        {category.name}
      </span>
      <div className="relative w-36 shrink-0">
        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground pointer-events-none">
          {getCurrencySymbol(currency)}
        </span>
        <Input
          value={draft}
          onChange={(event) => onUpdateDraft(category.id, event.target.value)}
          placeholder={t('budget.categoryBudgets.noCap')}
          aria-label={t('budget.categoryBudgets.amountAriaLabel', {
            category: category.name,
          })}
          disabled={isSaving}
          inputMode="decimal"
          autoComplete="off"
          className="h-9 pl-6 pr-7 text-right text-base tabular-nums sm:text-sm"
        />
        <ClearButton
          isVisible={0 < draft.length}
          category={category}
          isSaving={isSaving}
          onClear={onClearDraft}
        />
      </div>
    </div>
  );
};

const ClearButton = ({
  isVisible,
  category,
  isSaving,
  onClear,
}: {
  isVisible: boolean;
  category: Category;
  isSaving: boolean;
  onClear: (categoryId: string) => void;
}) => {
  const { t } = useTranslation();

  if (isVisible) {
    return (
      <button
        type="button"
        onClick={() => onClear(category.id)}
        disabled={isSaving}
        aria-label={t('budget.categoryBudgets.clearAriaLabel', {
          category: category.name,
        })}
        className="absolute right-1.5 top-1/2 -translate-y-1/2 h-6 w-6 inline-flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors disabled:opacity-50 after:absolute after:-inset-2.5 after:content-['']"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    );
  } else {
    return null;
  }
};

const pickAllocatedClass = (isOverGlobal: boolean) => {
  if (isOverGlobal) {
    return 'text-destructive-ink font-medium';
  }

  return '';
};

const EmptyState = () => {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col items-center text-center py-12 px-4">
      <FolderOpen
        className="h-12 w-12 text-muted-foreground/50 mb-3"
        aria-hidden="true"
      />
      <p className="text-sm font-medium">
        {t('budget.categoryBudgets.noCategories')}
      </p>
      <p className="text-xs text-muted-foreground mt-1 max-w-[260px]">
        {t('budget.categoryBudgets.noCategoriesHelp')}
      </p>
    </div>
  );
};

const ErrorMessage = ({
  isVisible,
  message,
}: {
  isVisible: boolean;
  message: string | null;
}) => {
  if (isVisible) {
    return (
      <p
        role="alert"
        className="text-xs text-destructive-ink px-6 pb-2 shrink-0"
      >
        {message}
      </p>
    );
  } else {
    return null;
  }
};

const SaveContent = ({ isSaving }: { isSaving: boolean }) => {
  const { t } = useTranslation();

  if (isSaving) {
    return (
      <>
        <Loader2 className="h-4 w-4 animate-spin" />
        {t('common.saving')}
      </>
    );
  } else {
    return <>{t('common.save')}</>;
  }
};
