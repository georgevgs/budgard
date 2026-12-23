import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import SlidersHorizontal from 'lucide-react/dist/esm/icons/sliders-horizontal';
import TagIcon from 'lucide-react/dist/esm/icons/tag';
import { Button } from '@/common/ui/button';
import GlassIconButton from '@/common/components/common/GlassIconButton/GlassIconButton';
import type { TranslateFunction } from '@/constants/translate';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/common/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/common/ui/select';
import { ActivityCategorySelect } from '@/pages/activity/components/ActivityCategorySelect';
import ActivityFilterModeToggle from '@/pages/activity/components/ActivityFilterModeToggle/ActivityFilterModeToggle';
import { ActivityPeriodSelector } from '@/pages/activity/components/ActivityPeriodSelector';
import type {
  ActivityPeriod,
  FilterMode,
} from '@/pages/activity/hooks/useActivityFeed';
import type { Category } from '@/types/Category';
import type { Tag } from '@/types/Tag';
import { getColorFill } from '@/constants/categoryColor';
import SheetHandle from '@/common/components/common/SheetHandle/SheetHandle';
import { SHEET_BUTTON } from '@/constants/sheetButton';

type ActivityFilterPanelProps = {
  categories: Category[];
  tags: Tag[];
  period: ActivityPeriod;
  selectedCategoryId: string | null;
  selectedTagId: string | null;
  categoryFilterMode: FilterMode;
  tagFilterMode: FilterMode;
  onPeriodChange: (period: ActivityPeriod) => void;
  onCategoryChange: (categoryId: string | null) => void;
  onTagChange: (tagId: string | null) => void;
  onCategoryModeChange: (mode: FilterMode) => void;
  onTagModeChange: (mode: FilterMode) => void;
};

// The rarer refinements live behind one round button, which carries a count
// so an active choice remains visible without making every visit scan a
// control dashboard. All, spent or received sits on the page instead, see
// ActivityKindFilter.
export const ActivityFilterPanel = (props: ActivityFilterPanelProps) => {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const activeCount = countActive(
    props.period,
    props.selectedCategoryId,
    props.selectedTagId,
  );

  const handleClear = () => {
    props.onPeriodChange('month');
    props.onCategoryChange(null);
    props.onTagChange(null);
    props.onCategoryModeChange('include');
    props.onTagModeChange('include');
  };

  const handleCategoryChange = (categoryId: string | null) => {
    props.onCategoryChange(categoryId);
    if (null === categoryId) {
      props.onCategoryModeChange('include');
    }
  };

  const handleTagChange = (value: string) => {
    if (value === 'all') {
      props.onTagChange(null);
      props.onTagModeChange('include');

      return;
    }

    props.onTagChange(value);
  };

  return (
    <>
      {renderTrigger(activeCount, () => setIsOpen(true), t)}
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        {renderPanel(
          props,
          activeCount,
          handleClear,
          handleCategoryChange,
          handleTagChange,
          () => setIsOpen(false),
          t,
        )}
      </Dialog>
    </>
  );
};

const renderTrigger = (
  activeCount: number,
  onOpen: () => void,
  t: TranslateFunction,
) => (
  <GlassIconButton
    label={getTriggerLabel(activeCount, t)}
    onClick={onOpen}
    className="relative"
  >
    <SlidersHorizontal />
    {renderCountBadge(activeCount)}
  </GlassIconButton>
);

const renderPanel = (
  props: ActivityFilterPanelProps,
  activeCount: number,
  onClear: () => void,
  onCategoryChange: (categoryId: string | null) => void,
  onTagChange: (value: string) => void,
  onClose: () => void,
  t: TranslateFunction,
) => (
  <DialogContent className="sm:max-w-[440px]" onOpenChange={onClose}>
    <SheetHandle />
    <DialogHeader className="sm:pr-10" data-draggable-area>
      <DialogTitle className="text-xl">
        {t('activity.refine.title')}
      </DialogTitle>
      <DialogDescription>{t('activity.refine.description')}</DialogDescription>
    </DialogHeader>
    <div className="space-y-5">
      {renderPeriodControl(props, t)}
      <div>
        <ActivityCategorySelect
          categories={props.categories}
          selectedCategoryId={props.selectedCategoryId}
          onChange={onCategoryChange}
        />
        <ActivityFilterModeToggle
          isVisible={null !== props.selectedCategoryId}
          mode={props.categoryFilterMode}
          label={t('activity.filterMode.categoryLabel')}
          onModeChange={props.onCategoryModeChange}
        />
      </div>
      <div>
        <ActivityTagSelect
          tags={props.tags}
          selectedTagId={props.selectedTagId}
          onChange={onTagChange}
        />
        <ActivityFilterModeToggle
          isVisible={null !== props.selectedTagId}
          mode={props.tagFilterMode}
          label={t('activity.filterMode.tagLabel')}
          onModeChange={props.onTagModeChange}
        />
      </div>
    </div>
    <div className="flex flex-wrap gap-3 pt-2 sm:justify-end">
      <Button
        type="button"
        variant="secondary"
        className={SHEET_BUTTON}
        onClick={onClear}
        disabled={activeCount === 0}
      >
        {t('activity.refine.clear')}
      </Button>
      <Button type="button" className={SHEET_BUTTON} onClick={onClose}>
        {t('activity.refine.done')}
      </Button>
    </div>
  </DialogContent>
);

const renderPeriodControl = (
  props: ActivityFilterPanelProps,
  t: TranslateFunction,
) => (
  <section aria-labelledby="activity-period-label">
    <p
      id="activity-period-label"
      className="mb-2 text-xs font-semibold text-muted-foreground"
    >
      {t('activity.period.label')}
    </p>
    <ActivityPeriodSelector
      period={props.period}
      onPeriodChange={props.onPeriodChange}
    />
  </section>
);

const ActivityTagSelect = ({
  tags,
  selectedTagId,
  onChange,
}: {
  tags: Tag[];
  selectedTagId: string | null;
  onChange: (value: string) => void;
}) => {
  const { t } = useTranslation();

  return (
    <Select
      value={selectedTagId ?? 'all'}
      onValueChange={onChange}
      disabled={0 === tags.length}
    >
      <SelectTrigger
        className="h-11 w-full rounded-xl border-input bg-card shadow-none [&>span]:flex-1 [&>span]:text-left"
        aria-label={t('activity.filterByTag')}
      >
        <TagIcon className="mr-2 h-4 w-4 shrink-0 text-primary-ink" />
        <SelectValue placeholder={t('activity.allTags')} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">{t('activity.allTags')}</SelectItem>
        {tags.map((tag) => renderTagOption(tag))}
      </SelectContent>
    </Select>
  );
};

const countActive = (
  period: ActivityPeriod,
  categoryId: string | null,
  tagId: string | null,
): number => {
  let count = 0;
  if (period !== 'month') {
    count += 1;
  }
  if (categoryId) {
    count += 1;
  }
  if (tagId) {
    count += 1;
  }

  return count;
};

const getTriggerLabel = (activeCount: number, t: TranslateFunction): string => {
  if (activeCount === 0) {
    return t('activity.refine.trigger');
  }

  return t('activity.refine.triggerWithCount', { count: activeCount });
};

const renderCountBadge = (activeCount: number) => {
  if (activeCount === 0) {
    return null;
  }

  return (
    <span
      aria-hidden="true"
      className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-foreground px-1.5 text-[11px] font-bold text-background"
    >
      {activeCount}
    </span>
  );
};

const renderTagOption = (tag: Tag) => (
  <SelectItem key={tag.id} value={tag.id}>
    <span className="flex items-center gap-2">
      <span
        className="h-2.5 w-2.5 rounded-full"
        style={{ backgroundColor: getColorFill(tag.color) }}
        aria-hidden="true"
      />
      {tag.name}
    </span>
  </SelectItem>
);
