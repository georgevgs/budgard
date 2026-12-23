import { useMemo, useState, useTransition } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import { useTagsData } from '@/common/contexts/DataContext';
import { useTagOps } from '@/common/hooks/dataOps/useTagOps';
import { dataColors } from '@/design/palette';
import type { Tag } from '@/types/Tag';
import type { ExpenseFormData } from '@/pages/expenses/validations';
import { isSameName, toNameKey } from '@/constants/names';

export const useTagPicker = (form: UseFormReturn<ExpenseFormData>) => {
  const tags = useTagsData();
  const { handleTagCreate } = useTagOps();
  const [isTagPopoverOpen, setIsTagPopoverOpen] = useState(false);
  const [tagSearch, setTagSearch] = useState('');
  const [isCreatingTag, startTagCreation] = useTransition();

  const tagId = form.watch('tag_id');
  const selectedTag = findTagOrNull(tags, tagId);

  // The picked tag is hidden from the list, choosing it again changes nothing.
  const filteredTags = useMemo(() => {
    const unselected = tags.filter((tag) => tagId !== tag.id);
    if (!tagSearch) {
      return unselected;
    }

    const lower = toNameKey(tagSearch);

    return unselected.filter((tag) => toNameKey(tag.name).includes(lower));
  }, [tags, tagId, tagSearch]);

  // Trimmed on both sides: the create below trims, and iOS appends a space
  // after a keyboard suggestion, so "Food " must still match "Food".
  const hasExactMatch = tags.some((tag) => isSameName(tag.name, tagSearch));
  const shouldShowCreateOption = tagSearch.trim().length > 0 && !hasExactMatch;

  const setTagId = (id: string | undefined) => {
    form.setValue('tag_id', id, { shouldValidate: true, shouldDirty: true });
  };

  const handleTagSelect = (id: string) => {
    setTagId(id);
    setIsTagPopoverOpen(false);
    setTagSearch('');
  };

  const handleTagRemove = () => setTagId(undefined);

  const handleTagCreateInline = () => {
    if (!tagSearch.trim() || isCreatingTag) {
      return;
    }
    // Enter can reach here with an existing name; pick it rather than send a
    // create the database refuses (tags_user_id_name_key).
    const existing = tags.find((tag) => isSameName(tag.name, tagSearch));
    if (existing) {
      handleTagSelect(existing.id);

      return;
    }

    startTagCreation(async () => {
      try {
        const color = dataColors[tags.length % dataColors.length];
        const newTag = await handleTagCreate(tagSearch.trim(), color);
        handleTagSelect(newTag.id);
      } catch {
        // error already shown via toast
      }
    });
  };

  return {
    isTagPopoverOpen,
    setIsTagPopoverOpen,
    tagSearch,
    setTagSearch,
    selectedTag,
    filteredTags,
    shouldShowCreateOption,
    isCreatingTag,
    handleTagSelect,
    handleTagRemove,
    handleTagCreateInline,
  };
};

export type UseTagPickerReturn = ReturnType<typeof useTagPicker>;

const findTagOrNull = (tags: Tag[], id: string | undefined): Tag | null =>
  tags.find((tag) => id === tag.id) ?? null;
