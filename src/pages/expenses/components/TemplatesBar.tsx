import { memo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/common/ui/button';
import CategoryIcon from '@/common/components/common/CategoryIcon/CategoryIcon';
import { TemplateDeleteDialog } from '@/pages/expenses/components/TemplateDeleteDialog';
import X from 'lucide-react/dist/esm/icons/x';
import { cn, formatCurrency } from '@/constants/utils';
import type { TranslateFunction } from '@/constants/translate';
import type { ExpenseTemplate } from '@/types/ExpenseTemplate';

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
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <p className="tile-label">{t('templates.title')}</p>
          <Button
            variant="ghost"
            size="sm"
            className="-mr-2.5 h-11 rounded-full px-2.5 text-[0.8125rem] font-semibold text-muted-foreground hover:bg-transparent hover:text-foreground"
            onClick={() => setIsManaging(!isManaging)}
          >
            {renderManageLabel(isManaging, t)}
          </Button>
        </div>

        <div
          className={cn(
            '-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 scrollbar-none',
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
                  'flex min-h-11 items-center gap-1.5 rounded-full bg-muted px-3',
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
    return 'pt-4 pr-8';
  } else {
    return undefined;
  }
};

const renderCategoryIndicator = (template: ExpenseTemplate) => {
  const category = template.category;
  if (undefined === category || null === category) {
    return null;
  }

  return <CategoryIcon category={category} />;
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
      className="absolute -top-4 -right-4 flex size-11 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      aria-label={t('expenses.deleteTemplate', { name: template.description })}
    >
      <span className="flex size-6 items-center justify-center rounded-full bg-destructive text-destructive-foreground">
        <X className="size-3.5" aria-hidden="true" />
      </span>
    </button>
  );
};
