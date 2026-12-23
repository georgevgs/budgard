import { useTranslation } from 'react-i18next';
import type { UseFormReturn } from 'react-hook-form';
import TagIcon from 'lucide-react/dist/esm/icons/tag';
import {
  FormControl,
  FormField,
  FormItem,
  FormMessage,
} from '@/common/ui/form';
import { Popover, PopoverContent, PopoverTrigger } from '@/common/ui/popover';
import { Button } from '@/common/ui/button';
import { Input } from '@/common/ui/input';
import { cn } from '@/constants/utils';
import { TagChip } from '@/pages/expenses/components/TagChip';
import {
  renderCreateTagOption,
  renderNoTagsMessage,
} from '@/constants/expensesFormHelpers';
import type { UseTagPickerReturn } from '@/pages/expenses/hooks/useTagPicker';
import {
  useTagListboxNav,
  type UseTagListboxNavReturn,
} from '@/pages/expenses/hooks/useTagListboxNav';
import type { ExpenseFormData } from '@/pages/expenses/validations';
import type { Tag } from '@/types/Tag';
import { getColorFill } from '@/constants/categoryColor';

type ExpenseTagFieldProps = {
  form: UseFormReturn<ExpenseFormData>;
  tagPicker: UseTagPickerReturn;
};

export const ExpenseTagField = ({ form, tagPicker }: ExpenseTagFieldProps) => {
  const { t } = useTranslation();
  const nav = useTagListboxNav(tagPicker);

  return (
    <FormField
      control={form.control}
      name="tag_id"
      render={() => (
        <FormItem>
          <SelectedTag
            tag={tagPicker.selectedTag}
            onRemove={tagPicker.handleTagRemove}
          />
          <Popover
            open={tagPicker.isTagPopoverOpen}
            onOpenChange={tagPicker.setIsTagPopoverOpen}
            modal={false}
          >
            <PopoverTrigger asChild>
              <FormControl>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full justify-start font-normal text-muted-foreground"
                >
                  <span className="flex items-center gap-2">
                    <TagIcon className="h-4 w-4" />
                    {t(triggerLabelKey(tagPicker.selectedTag))}
                  </span>
                </Button>
              </FormControl>
            </PopoverTrigger>
            <PopoverContent className="w-full p-0" align="start">
              <div className="p-2">
                <Input
                  placeholder={t('expenses.tagSearchPlaceholder')}
                  value={tagPicker.tagSearch}
                  onChange={(e) => tagPicker.setTagSearch(e.target.value)}
                  onKeyDown={nav.handleSearchKeyDown}
                  role="combobox"
                  aria-expanded={tagPicker.isTagPopoverOpen}
                  aria-controls={nav.listboxId}
                  aria-activedescendant={nav.getActiveDescendant()}
                  aria-autocomplete="list"
                  autoFocus
                />
              </div>
              <div className="max-h-[200px] overflow-y-auto">
                <div id={nav.listboxId} role="listbox">
                  {renderTagOptions(tagPicker, nav)}
                </div>
                {renderCreateTagOption(
                  tagPicker.shouldShowCreateOption,
                  tagPicker.isCreatingTag,
                  tagPicker.tagSearch,
                  tagPicker.handleTagCreateInline,
                  t,
                )}
                {renderNoTagsMessage(
                  tagPicker.filteredTags.length,
                  tagPicker.shouldShowCreateOption,
                  t,
                )}
              </div>
            </PopoverContent>
          </Popover>
          <FormMessage />
        </FormItem>
      )}
    />
  );
};

const SelectedTag = ({
  tag,
  onRemove,
}: {
  tag: Tag | null;
  onRemove: () => void;
}) => {
  if (null !== tag) {
    return (
      <div className="flex flex-wrap">
        <TagChip tag={tag} onRemove={onRemove} />
      </div>
    );
  } else {
    return null;
  }
};

const triggerLabelKey = (tag: Tag | null): string => {
  if (null !== tag) {
    return 'expenses.changeTag';
  } else {
    return 'expenses.addTag';
  }
};

const renderTagOptions = (
  tagPicker: UseTagPickerReturn,
  nav: UseTagListboxNavReturn,
) =>
  tagPicker.filteredTags.map((tag, index) => (
    <button
      key={tag.id}
      id={nav.getOptionId(index)}
      type="button"
      role="option"
      aria-selected={index === nav.activeIndex}
      className={cn(
        'w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-accent text-left focus-visible:outline-none focus-visible:bg-accent',
        index === nav.activeIndex && 'bg-accent',
      )}
      onClick={() => tagPicker.handleTagSelect(tag.id)}
    >
      <div
        className="w-3 h-3 rounded-full shrink-0"
        style={{ backgroundColor: getColorFill(tag.color) }}
      />
      {tag.name}
    </button>
  ));
