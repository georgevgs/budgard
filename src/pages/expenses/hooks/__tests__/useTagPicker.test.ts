import { act, renderHook } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useTagPicker } from '@/pages/expenses/hooks/useTagPicker';
import type { ExpenseFormData } from '@/pages/expenses/validations';
import type { Tag } from '@/types/Tag';

const mocks = vi.hoisted(() => ({ create: vi.fn() }));

const FOOD = { id: 'tag-food', name: 'Food', color: '#000000' } as Tag;
const TRAVEL = { id: 'tag-travel', name: 'Travel', color: '#111111' } as Tag;

vi.mock('@/common/contexts/DataContext', () => ({
  useTagsData: () => [FOOD, TRAVEL],
}));

vi.mock('@/common/hooks/dataOps/useTagOps', () => ({
  useTagOps: () => ({ handleTagCreate: mocks.create }),
}));

const renderPicker = () =>
  renderHook(() => {
    const form = useForm<ExpenseFormData>();

    return { picker: useTagPicker(form), form };
  });

describe('useTagPicker', () => {
  beforeEach(() => {
    mocks.create.mockReset();
  });

  // iOS appends a space after a keyboard suggestion. The create trims it, so
  // offering "Create" here sent a name the database already had.
  it('does not offer to create a tag that exists apart from a trailing space', () => {
    const { result } = renderPicker();

    act(() => {
      result.current.picker.setTagSearch('food ');
    });

    expect(result.current.picker.shouldShowCreateOption).toBe(false);
    expect(result.current.picker.filteredTags).toEqual([FOOD]);
  });

  it('selects the existing tag instead of creating a duplicate', () => {
    const { result } = renderPicker();

    act(() => {
      result.current.picker.setTagSearch('Food ');
    });
    act(() => {
      result.current.picker.handleTagCreateInline();
    });

    expect(mocks.create).not.toHaveBeenCalled();
    expect(result.current.form.getValues('tag_id')).toBe('tag-food');
  });

  it('replaces the picked tag when another one is chosen', () => {
    const { result } = renderPicker();

    act(() => result.current.picker.handleTagSelect('tag-food'));
    expect(result.current.picker.selectedTag).toEqual(FOOD);
    expect(result.current.picker.filteredTags).toEqual([TRAVEL]);

    act(() => result.current.picker.handleTagSelect('tag-travel'));
    expect(result.current.form.getValues('tag_id')).toBe('tag-travel');
    expect(result.current.picker.selectedTag).toEqual(TRAVEL);
  });

  it('clears the tag when it is removed', () => {
    const { result } = renderPicker();

    act(() => result.current.picker.handleTagSelect('tag-food'));
    act(() => result.current.picker.handleTagRemove());

    expect(result.current.form.getValues('tag_id')).toBeUndefined();
    expect(result.current.picker.selectedTag).toBeNull();
  });

  it('picks the tag it has just created', async () => {
    mocks.create.mockResolvedValue({ id: 'tag-work', name: 'Work' });
    const { result } = renderPicker();

    act(() => result.current.picker.setTagSearch('Work '));
    await act(async () => result.current.picker.handleTagCreateInline());

    expect(mocks.create).toHaveBeenCalledWith('Work', expect.any(String));
    expect(result.current.form.getValues('tag_id')).toBe('tag-work');
  });

  it('still offers a genuinely new tag', () => {
    const { result } = renderPicker();

    act(() => {
      result.current.picker.setTagSearch('Work ');
    });

    expect(result.current.picker.shouldShowCreateOption).toBe(true);
  });
});
