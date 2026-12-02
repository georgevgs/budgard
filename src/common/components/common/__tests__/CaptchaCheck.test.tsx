import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { TurnstileInstance } from '@marsidev/react-turnstile';
import CaptchaCheck from '@/common/components/common/CaptchaCheck/CaptchaCheck';

vi.mock('@marsidev/react-turnstile', () => ({
  Turnstile: ({ onError }: { onError: () => void }) => (
    <button type="button" onClick={onError}>
      fail widget
    </button>
  ),
}));

describe('CaptchaCheck', () => {
  it('explains a failed check and offers a retry that resets the widget', () => {
    const turnstileRef = createRef<TurnstileInstance | null>();
    const reset = vi.fn();
    Object.assign(turnstileRef, { current: { reset } });
    const onTokenChange = vi.fn();

    render(
      <CaptchaCheck
        turnstileRef={turnstileRef}
        onTokenChange={onTokenChange}
      />,
    );

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('fail widget'));

    expect(onTokenChange).toHaveBeenCalledWith(null);
    expect(screen.getByRole('alert')).toHaveTextContent('auth.captchaFailed');

    fireEvent.click(screen.getByRole('button', { name: 'common.tryAgain' }));

    expect(reset).toHaveBeenCalled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
