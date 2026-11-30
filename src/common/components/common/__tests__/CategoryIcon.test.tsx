import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import CategoryIcon from '@/common/components/common/CategoryIcon/CategoryIcon';
import type { Category } from '@/types/Category';

const sourceOf = (
  category: Pick<Category, 'name' | 'icon' | 'type'>,
): string => {
  const { container } = render(<CategoryIcon category={category} />);
  const image = container.querySelector('img');
  if (null === image) {
    throw new Error('CategoryIcon rendered no image');
  }

  return image.getAttribute('src') ?? '';
};

describe('CategoryIcon', () => {
  it('prefers a saved icon to the automatic one', () => {
    expect(sourceOf({ name: 'Housing', icon: '🍔' })).toContain('hamburger');
  });

  it('falls back to a label for an emoji outside the set', () => {
    expect(sourceOf({ name: 'Custom', icon: '🪴' })).toContain('label');
  });

  it.each([
    [' Transportation ', null, 'automobile'],
    ['Υγεία', '', 'pill'],
    ['Custom expenses', null, 'label'],
  ])('draws an automatic icon for expense category %s', (name, icon, asset) => {
    expect(sourceOf({ name, icon })).toContain(asset);
  });

  it.each([
    ['Μισθός', 'briefcase'],
    ['Custom income', 'money-bag'],
  ])('draws an automatic icon for income category %s', (name, asset) => {
    expect(sourceOf({ name, icon: null, type: 'income' })).toContain(asset);
  });

  it('is decorative, never announced or shown as text', () => {
    const { container } = render(
      <CategoryIcon category={{ name: 'Food', icon: null }} />,
    );

    expect(container.querySelector('img')).toHaveAttribute('alt', '');
    expect(container).not.toHaveTextContent('🍔');
  });
});
