import { memo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/common/ui/button';
import { CategoryIcon } from '@/common/components/common/CategoryIcon';
import { TemplateDeleteDialog } from '@/pages/expenses/components/TemplateDeleteDialog';
import X from 'lucide-react/dist/esm/icons/x';
import { cn, formatCurrency } from '@/constants/utils';
import type { TranslateFunction } from '@/constants/translate';
import type { ExpenseTemplate } from '@/types/ExpenseTemplate';
import { getColorFill } from '@/constants/categoryColor';

type TemplatesBarProps = {
  templates: ExpenseTemplate[];
  defaultCurrency: string;
  onUse: (template: ExpenseTemplate) => void;
  onDelete: (templateId: string) => void;
};

const TemplatesBarComponent = ({
  templates,
  defaultCurrency,
  onUse,
  onDelete,
}: TemplatesBarProps) => {
  const { t } = useTranslation();
  const [isManaging, setIsManaging] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ExpenseTemplate | null>(
    null,
  );

  if (templates.length === 0) {
    return null;
  }

  const handleTemplateClick = (template: ExpenseTemplate) => {
    if (isManaging) {
      return;
    }
    onUse(template);
  };

  const handleDeleteClick = (
    e: React.MouseEvent,
    template: ExpenseTemplate,
  ) => {
    e.stopPropagation();
    setDeleteTarget(template);
  };

  const handleConfirmDelete = () => {
    if (deleteTarget) {
      onDelete(deleteTarget.id);
      setDeleteTarget(null);
    }
  };

  return (
    <>
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="tile-label">{t('templates.title')}</p>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 rounded-full px-2.5 text-[0.8125rem] font-semibold text-muted-foreground hover:bg-transparent hover:text-foreground"
            onClick={() => setIsManaging(!isManaging)}
          >
            {renderManageLabel(isManaging, t)}
          </Button>
        </div>

        <div
          className={cn(
            'flex gap-2 overflow-x-auto pb-1 scrollbar-none',
            getTemplatesListClass(isManaging),
          )}
        >
          {templates.map((template) => (
            <div key={template.id} className="relative shrink-0">
              <button
                type="button"
                onClick={() => handleTemplateClick(template)}
                disabled={isManaging}
                className={cn(
                  'flex min-h-10 items-center gap-1.5 rounded-full bg-tile px-3',
                  'text-[0.8125rem] whitespace-nowrap transition-colors',
                  getTemplateButtonStateClass(isManaging),
                )}
                aria-label={t('templates.useTemplate', {
                  description: template.description,
                })}
              >
                {renderCategoryIndicator(template)}
                <span className="font-medium">{template.description}</span>
                <span className="text-muted-foreground tabular-nums">
                  {formatCurrency(
                    template.amount,
                    template.original_currency ?? defaultCurrency,
                  )}
                </span>
              </button>
              {renderDeleteButton(isManaging, template, handleDeleteClick, t)}
            </div>
          ))}
        </div>
      </div>

      <TemplateDeleteDialog
        open={deleteTarget !== null}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </>
  );
};

// Memoised: the parent re-renders on every data mutation, this subtree does not.
export const TemplatesBar = memo(TemplatesBarComponent);
const renderManageLabel = (
  isManaging: boolean,
  t: TranslateFunction,
): string => {
  if (isManaging) {
    return t('templates.done');
  }

  return t('templates.manage');
};

const getTemplateButtonStateClass = (isManaging: boolean): string => {
  if (isManaging) {
    return 'cursor-default';
  }

  return 'hover:bg-accent/50 active:bg-accent cursor-pointer';
};

const getTemplatesListClass = (isManaging: boolean): string | undefined => {
  if (isManaging) {
    return 'pt-2 pr-2';
  }

  return undefined;
};

const renderCategoryIndicator = (template: ExpenseTemplate) => {
  if (!template.category) {
    return null;
  }

  if (template.category.icon) {
    return <CategoryIcon icon={template.category.icon} />;
  }

  return (
    <div
      className="w-2.5 h-2.5 rounded-full shrink-0"
      style={{ backgroundColor: getColorFill(template.category.color) }}
      aria-hidden="true"
    />
  );
};

const renderDeleteButton = (
  isManaging: boolean,
  template: ExpenseTemplate,
  onClick: (e: React.MouseEvent, template: ExpenseTemplate) => void,
  t: TranslateFunction,
) => {
  if (!isManaging) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={(e) => onClick(e, template)}
      className="absolute -top-3 -right-3 flex h-11 w-11 items-center justify-center rounded-full bg-destructive text-destructive-foreground transition-colors hover:bg-destructive/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      aria-label={t('expenses.deleteTemplate', { name: template.description })}
    >
      <X className="h-3 w-3" />
    </button>
  );
};
