import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { BentoTile } from '@/common/components/bento/BentoTile';

describe('BentoTile', () => {
  it('calls onClick when a link tile is tapped', () => {
    const onClick = vi.fn();
    render(
      <MemoryRouter>
        <BentoTile to="/plan" ariaLabel="Open plan" onClick={onClick}>
          Plan
        </BentoTile>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('link', { name: 'Open plan' }));

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('calls onClick when a button tile is tapped', () => {
    const onClick = vi.fn();
    render(
      <BentoTile ariaLabel="Open sheet" onClick={onClick}>
        Sheet
      </BentoTile>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open sheet' }));

    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
