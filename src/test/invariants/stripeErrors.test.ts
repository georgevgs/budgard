import { describe, expect, it } from 'vitest';
import { describeStripeError } from '@/../supabase/functions/_shared/stripeErrors.ts';

describe('describeStripeError', () => {
  it('keeps type, code and param and drops the message', () => {
    const body = JSON.stringify({
      error: {
        type: 'invalid_request_error',
        code: 'email_invalid',
        param: 'customer_email',
        message: 'Invalid email address: fixture@example.invalid',
      },
    });
    const described = describeStripeError(400, body);

    expect(described).toBe(
      'status 400 type=invalid_request_error code=email_invalid param=customer_email',
    );
    expect(described).not.toContain('fixture@example.invalid');
  });

  it('omits the fields Stripe did not send', () => {
    const body = JSON.stringify({
      error: { type: 'api_error', message: 'fixture@example.invalid' },
    });

    expect(describeStripeError(500, body)).toBe('status 500 type=api_error');
  });

  it('reports only the status for a body that is not JSON', () => {
    expect(
      describeStripeError(502, '<html>fixture@example.invalid</html>'),
    ).toBe('status 502');
  });

  it('reports only the status for JSON without an error object', () => {
    expect(
      describeStripeError(502, '{"message":"fixture@example.invalid"}'),
    ).toBe('status 502');
  });
});
