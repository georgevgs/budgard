import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  corsHeadersFor,
  jsonResponder,
} from '@/../supabase/functions/_shared/cors.ts';
import { resolveStripeCustomerReference } from '@/../supabase/functions/_shared/stripeBilling.ts';
import { describeStripeError } from '@/../supabase/functions/_shared/stripeErrors.ts';
import { loadEdgeHandler } from './edgeFunctionHarness';

const portalRequest = (method: string, isAuthorized = true) => {
  const headers = new Headers();
  if (isAuthorized) {
    headers.set('Authorization', `Bearer ${'a'.repeat(40)}`);
  }

  return new Request('https://example.test', { method, headers });
};

type SubscriptionRead = {
  data: { stripe_customer_id: string } | null;
  error: unknown;
};

type UserLookup = {
  data: { user: { id: string } | null };
  error: unknown;
};

const setup = ({
  isPasswordless = true,
  userLookup = { data: { user: { id: 'user-1' } }, error: null },
  subscription = { data: null, error: null },
}: {
  isPasswordless?: boolean;
  userLookup?: UserLookup;
  subscription?: SubscriptionRead;
} = {}) => {
  const getUser = vi.fn().mockResolvedValue(userLookup);
  const maybeSingle = vi.fn().mockResolvedValue(subscription);
  const from = vi.fn(() => ({ select: vi.fn(() => ({ maybeSingle })) }));
  const userClient = { auth: { getUser }, from };
  const fetchStripe = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ url: 'https://billing.test/portal' }),
  });
  vi.stubGlobal('fetch', fetchStripe);
  const handler = loadEdgeHandler('stripe-portal', {
    createClient: () => userClient,
    corsHeadersFor,
    jsonResponder,
    isPasswordlessSession: vi.fn().mockReturnValue(isPasswordless),
    resolveStripeCustomerReference,
    describeStripeError,
  });

  return { handler, fetchStripe, from };
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('stripe portal', () => {
  it('rejects a GET with 405', async () => {
    const { handler } = setup();
    const response = await handler(portalRequest('GET'));

    expect(response.status).toBe(405);
    expect(await response.json()).toEqual({ error: 'Method not allowed' });
  });

  it('refuses a request without an Authorization header', async () => {
    const { handler, fetchStripe } = setup();
    const response = await handler(portalRequest('POST', false));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: 'Missing authorization header',
    });
    expect(fetchStripe).not.toHaveBeenCalled();
  });

  it('refuses a token the auth server rejects', async () => {
    const { handler, fetchStripe } = setup({
      userLookup: { data: { user: null }, error: new Error('bad token') },
    });
    const response = await handler(portalRequest('POST'));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'Unauthorized' });
    expect(fetchStripe).not.toHaveBeenCalled();
  });

  it('asks a password session to sign in again', async () => {
    const { handler, fetchStripe, from } = setup({ isPasswordless: false });
    const response = await handler(portalRequest('POST'));

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: 'reauth_required' });
    expect(from).not.toHaveBeenCalled();
    expect(fetchStripe).not.toHaveBeenCalled();
  });

  it('says there is no subscription without a Stripe customer', async () => {
    const { handler, fetchStripe } = setup();
    const response = await handler(portalRequest('POST'));

    expect(response.status).toBe(404);
    expect(fetchStripe).not.toHaveBeenCalled();
  });

  it('opens the portal', async () => {
    const { handler, fetchStripe } = setup({
      subscription: { data: { stripe_customer_id: 'cus_123' }, error: null },
    });
    const response = await handler(portalRequest('POST'));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      url: 'https://billing.test/portal',
    });

    const body = fetchStripe.mock.calls[0][1].body as URLSearchParams;
    expect(body.get('customer')).toBe('cus_123');
    expect(body.get('return_url')).toBe('https://budgard.com/settings');
  });
});
