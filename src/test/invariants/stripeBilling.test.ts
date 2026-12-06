import { describe, expect, it, vi } from 'vitest';
import {
  cancelStripeSubscription,
  closeCheckoutSessionOrNull,
  hasPriorStripeSubscription,
  listLiveStripeSubscriptions,
  resolveStripeCustomerReference,
  shouldCancelStripeSubscription,
} from '../../../supabase/functions/_shared/stripeBilling.ts';

const SECRET_KEY = 'test-restricted-key';

describe('Stripe billing helpers', () => {
  it('maps Customer and Customer Account ids to their API parameters', () => {
    expect(resolveStripeCustomerReference('cus_123')).toEqual({
      parameter: 'customer',
      id: 'cus_123',
    });
    expect(resolveStripeCustomerReference('acct_123')).toEqual({
      parameter: 'customer_account',
      id: 'acct_123',
    });
    expect(resolveStripeCustomerReference('invalid_123')).toBeNull();
    expect(resolveStripeCustomerReference(null)).toBeNull();
  });

  it.each(['trialing', 'active', 'incomplete', 'past_due', 'unpaid', 'paused'])(
    'cancels a %s subscription before account deletion',
    (status) => {
      expect(shouldCancelStripeSubscription(status)).toBe(true);
    },
  );

  it.each(['canceled', 'incomplete_expired'])(
    'skips a terminal %s subscription',
    (status) => {
      expect(shouldCancelStripeSubscription(status)).toBe(false);
    },
  );

  it('cancels an active Stripe subscription', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 200 }));

    await cancelStripeSubscription({
      subscriptionId: 'sub_123',
      secretKey: SECRET_KEY,
      fetcher,
    });

    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith(
      'https://api.stripe.com/v1/subscriptions/sub_123',
      expect.objectContaining({
        method: 'DELETE',
        headers: expect.objectContaining({
          Authorization: `Bearer ${SECRET_KEY}`,
          'Stripe-Version': '2026-07-29.dahlia',
        }),
      }),
    );
  });

  it('accepts an already-canceled subscription on retry', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 400 }))
      .mockResolvedValueOnce(
        Response.json({ status: 'canceled' }, { status: 200 }),
      );

    await cancelStripeSubscription({
      subscriptionId: 'sub_123',
      secretKey: SECRET_KEY,
      fetcher,
    });

    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls[1]?.[1]).toEqual(
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('fails closed when Stripe cannot confirm cancellation', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 502 }))
      .mockResolvedValueOnce(
        Response.json({ status: 'active' }, { status: 200 }),
      );

    await expect(
      cancelStripeSubscription({
        subscriptionId: 'sub_123',
        secretKey: SECRET_KEY,
        fetcher,
      }),
    ).rejects.toThrow('Stripe cancellation failed with status 502');
  });

  it('rejects malformed subscription ids before calling Stripe', async () => {
    const fetcher = vi.fn();

    await expect(
      cancelStripeSubscription({
        subscriptionId: 'not-a-subscription',
        secretKey: SECRET_KEY,
        fetcher,
      }),
    ).rejects.toThrow('Invalid Stripe subscription id');
    expect(fetcher).not.toHaveBeenCalled();
  });
});

describe('listing live Stripe subscriptions', () => {
  const customerReference = { parameter: 'customer' as const, id: 'cus_123' };

  it('returns every chargeable subscription across pages', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({
          data: [
            { id: 'sub_1', status: 'active' },
            { id: 'sub_2', status: 'canceled' },
          ],
          has_more: true,
        }),
      )
      .mockResolvedValueOnce(
        Response.json({
          data: [
            { id: 'sub_3', status: 'unpaid' },
            { id: 'sub_4', status: 'incomplete_expired' },
          ],
          has_more: false,
        }),
      );

    await expect(
      listLiveStripeSubscriptions({
        customerReference,
        secretKey: SECRET_KEY,
        fetcher,
      }),
    ).resolves.toEqual(['sub_1', 'sub_3']);

    const firstUrl = new URL(fetcher.mock.calls[0]?.[0] as string);
    expect(firstUrl.searchParams.get('customer')).toBe('cus_123');
    expect(firstUrl.searchParams.get('status')).toBe('all');
    const secondUrl = new URL(fetcher.mock.calls[1]?.[0] as string);
    expect(secondUrl.searchParams.get('starting_after')).toBe('sub_2');
  });

  it('filters by Customer Account for Managed Payments customers', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(Response.json({ data: [], has_more: false }));

    await listLiveStripeSubscriptions({
      customerReference: { parameter: 'customer_account', id: 'acct_123' },
      secretKey: SECRET_KEY,
      fetcher,
    });

    const url = new URL(fetcher.mock.calls[0]?.[0] as string);
    expect(url.searchParams.get('customer_account')).toBe('acct_123');
    expect(url.searchParams.has('customer')).toBe(false);
  });

  it('reports a rejected query as unknown rather than blocking deletion', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 400 }));

    await expect(
      listLiveStripeSubscriptions({
        customerReference,
        secretKey: SECRET_KEY,
        fetcher,
      }),
    ).resolves.toBeNull();
  });

  it('throws on a transient failure so deletion stays retryable', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 503 }));

    await expect(
      listLiveStripeSubscriptions({
        customerReference,
        secretKey: SECRET_KEY,
        fetcher,
      }),
    ).rejects.toThrow('Stripe subscription listing failed with status 503');
  });
});

describe('trial history lookup', () => {
  it('finds a subscription on a customer left behind by a deleted account', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({ data: [{ id: 'cus_old' }, { id: 'cus_new' }] }),
      )
      .mockResolvedValueOnce(Response.json({ data: [] }))
      .mockResolvedValueOnce(Response.json({ data: [{ id: 'sub_1' }] }));

    await expect(
      hasPriorStripeSubscription({
        email: 'person@example.com',
        secretKey: SECRET_KEY,
        fetcher,
      }),
    ).resolves.toBe(true);
    expect(fetcher).toHaveBeenNthCalledWith(
      1,
      'https://api.stripe.com/v1/customers?email=person%40example.com&limit=100',
      expect.objectContaining({ method: 'GET' }),
    );
    expect(fetcher).toHaveBeenNthCalledWith(
      3,
      'https://api.stripe.com/v1/subscriptions?customer=cus_new&status=all&limit=1',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('reports no history for an email Stripe has never billed', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ data: [{ id: 'cus_1' }] }))
      .mockResolvedValueOnce(Response.json({ data: [] }));

    await expect(
      hasPriorStripeSubscription({
        email: 'new@example.com',
        secretKey: SECRET_KEY,
        fetcher,
      }),
    ).resolves.toBe(false);
  });

  it('throws when Stripe refuses the lookup, so the caller decides', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 403 }));

    await expect(
      hasPriorStripeSubscription({
        email: 'person@example.com',
        secretKey: SECRET_KEY,
        fetcher,
      }),
    ).rejects.toThrow('Stripe customer lookup failed with status 403');
  });
});

describe('closing a checkout session', () => {
  const SESSION_URL = 'https://api.stripe.com/v1/checkout/sessions/cs_123';

  const jsonResponse = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status });

  it('expires an open session so it cannot be paid', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ status: 'open', subscription: null }),
      )
      .mockResolvedValueOnce(jsonResponse({ status: 'expired' }));

    const result = await closeCheckoutSessionOrNull({
      sessionId: 'cs_123',
      secretKey: SECRET_KEY,
      fetcher,
    });

    expect(result).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher).toHaveBeenLastCalledWith(
      `${SESSION_URL}/expire`,
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: `Bearer ${SECRET_KEY}`,
        }),
      }),
    );
  });

  it('returns the subscription of a completed session', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        jsonResponse({ status: 'complete', subscription: 'sub_paid' }),
      );

    const result = await closeCheckoutSessionOrNull({
      sessionId: 'cs_123',
      secretKey: SECRET_KEY,
      fetcher,
    });

    expect(result).toBe('sub_paid');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('returns null for an expired session without expiring it again', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        jsonResponse({ status: 'expired', subscription: null }),
      );

    const result = await closeCheckoutSessionOrNull({
      sessionId: 'cs_123',
      secretKey: SECRET_KEY,
      fetcher,
    });

    expect(result).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('ignores a subscription id on a session that did not complete', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        jsonResponse({ status: 'expired', subscription: 'sub_unpaid' }),
      );

    const result = await closeCheckoutSessionOrNull({
      sessionId: 'cs_123',
      secretKey: SECRET_KEY,
      fetcher,
    });

    expect(result).toBeNull();
  });

  it('returns null when Stripe no longer has the session', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 404 }));

    const result = await closeCheckoutSessionOrNull({
      sessionId: 'cs_123',
      secretKey: SECRET_KEY,
      fetcher,
    });

    expect(result).toBeNull();
  });

  it('throws on a failed lookup so the account is kept', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 500 }));

    await expect(
      closeCheckoutSessionOrNull({
        sessionId: 'cs_123',
        secretKey: SECRET_KEY,
        fetcher,
      }),
    ).rejects.toThrow('Stripe checkout lookup failed with status 500');
  });

  it('throws on an unexpected payload', async () => {
    const fetcher = vi.fn().mockResolvedValue(jsonResponse({ id: 'cs_123' }));

    await expect(
      closeCheckoutSessionOrNull({
        sessionId: 'cs_123',
        secretKey: SECRET_KEY,
        fetcher,
      }),
    ).rejects.toThrow('Unexpected Stripe checkout session payload');
  });

  it('throws when the expiry fails so the account is kept', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ status: 'open', subscription: null }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 500 }));

    await expect(
      closeCheckoutSessionOrNull({
        sessionId: 'cs_123',
        secretKey: SECRET_KEY,
        fetcher,
      }),
    ).rejects.toThrow('Stripe checkout expiry failed with status 500');
  });

  it('rejects an id that is not a checkout session without calling Stripe', async () => {
    const fetcher = vi.fn();

    await expect(
      closeCheckoutSessionOrNull({
        sessionId: 'sub_123',
        secretKey: SECRET_KEY,
        fetcher,
      }),
    ).rejects.toThrow('Invalid Stripe checkout session id');
    expect(fetcher).not.toHaveBeenCalled();
  });
});
