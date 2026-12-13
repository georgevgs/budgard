import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useMenuOverlay } from '@/common/hooks/useMenuOverlay';

const renderOverlay = () =>
  renderHook(() => useMenuOverlay<'delete' | 'split'>());

describe('useMenuOverlay', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts with nothing open', () => {
    const { result } = renderOverlay();

    expect(result.current.overlay).toBe('none');
  });

  it('opens and closes the menu from Radix open changes', () => {
    const { result } = renderOverlay();

    act(() => {
      result.current.handleMenuOpenChange(true);
    });
    expect(result.current.overlay).toBe('menu');

    act(() => {
      result.current.handleMenuOpenChange(false);
    });
    expect(result.current.overlay).toBe('none');
  });

  it('shows the sheet only on the next tick after the menu closes', () => {
    const { result } = renderOverlay();

    act(() => {
      result.current.handleMenuOpenChange(true);
    });
    act(() => {
      result.current.handOffToOverlay('delete');
    });
    expect(result.current.overlay).toBe('none');

    act(() => {
      vi.runAllTimers();
    });
    expect(result.current.overlay).toBe('delete');
  });

  it('runs a handed-off action on the next tick, not inside the click', () => {
    const { result } = renderOverlay();
    const action = vi.fn();

    act(() => {
      result.current.handleMenuOpenChange(true);
    });
    act(() => {
      result.current.handOffToAction(action);
    });
    expect(action).not.toHaveBeenCalled();
    expect(result.current.overlay).toBe('none');

    act(() => {
      vi.runAllTimers();
    });
    expect(action).toHaveBeenCalledTimes(1);
    expect(result.current.overlay).toBe('none');
  });

  it('blurs the focused element before the handoff', () => {
    const { result } = renderOverlay();
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();
    expect(document.activeElement).toBe(input);

    act(() => {
      result.current.handOffToAction(vi.fn());
    });

    expect(document.activeElement).not.toBe(input);
    input.remove();
  });

  it('a menu close report does not wipe a sheet an item opened', () => {
    const { result } = renderOverlay();

    act(() => {
      result.current.showOverlay('split');
      result.current.handleMenuOpenChange(false);
    });

    expect(result.current.overlay).toBe('split');
  });

  it('a menu close report does not wipe a sheet an item opened, in the other order', () => {
    const { result } = renderOverlay();

    act(() => {
      result.current.handleMenuOpenChange(false);
      result.current.showOverlay('split');
    });

    expect(result.current.overlay).toBe('split');
  });

  it('closeOverlay puts everything away', () => {
    const { result } = renderOverlay();

    act(() => {
      result.current.showOverlay('split');
    });
    act(() => {
      result.current.closeOverlay();
    });

    expect(result.current.overlay).toBe('none');
  });
});
