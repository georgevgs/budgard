import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  corsHeadersFor,
  jsonResponder,
} from '@/../supabase/functions/_shared/cors.ts';
import { resolveStripeCustomerReference } from '@/../supabase/functions/_shared/stripeBilling.ts';
import { loadEdgeHandler } from './edgeFunctionHarness';

const AUTH_HEADER = `Bearer ${'a'.repeat(40)}`;

const deleteRequest = (method: string, isAuthorized = true) => {
  const headers = new Headers();
  if (isAuthorized) {
    headers.set('Authorization', AUTH_HEADER);
  }

  return new Request('https://example.test', { method, headers });
};

type UserLookup = {
  data: { user: { id: string } | null };
  error: unknown;
};

const setup = ({
  isRecent = true,
  userLookup = { data: { user: { id: 'user-1' } }, error: null },
  deletionError = null,
}: {
  isRecent?: boolean;
  userLookup?: UserLookup;
  deletionError?: Error | null;
} = {}) => {
  const getUser = vi.fn().mockResolvedValue(userLookup);
  const userClient = { auth: { getUser } };
  const adminClient = {};
  const runAccountDeletion = vi.fn();
  if (null === deletionError) {
    runAccountDeletion.mockResolvedValue(undefined);
  } else {
    runAccountDeletion.mockRejectedValue(deletionError);
  }
  const isRecentlyAuthenticated = vi.fn().mockReturnValue(isRecent);
  const handler = loadEdgeHandler('delete-account', {
    createClient: (...clientArguments: unknown[]) =>
      pickClient(clientArguments, userClient, adminClient),
    runAccountDeletion,
    corsHeadersFor,
    jsonResponder,
    isRecentlyAuthenticated,
    emptyStorageFolder: vi.fn(),
    cancelStripeSubscription: vi.fn(),
    closeCheckoutSessionOrNull: vi.fn(),
    listLiveStripeSubscriptions: vi.fn(),
    resolveStripeCustomerReference,
  });

  return { handler, runAccountDeletion, isRecentlyAuthenticated };
};

// The user client carries the caller's Authorization header as a third
// argument, the service-role client is built from a URL and a key alone.
const pickClient = (
  clientArguments: unknown[],
  userClient: unknown,
  adminClient: unknown,
) => {
  if (3 === clientArguments.length) {
    return userClient;
  } else {
    return adminClient;
  }
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('delete account', () => {
  it('rejects a GET with 405', async () => {
    const { handler, runAccountDeletion } = setup();
    const response = await handler(deleteRequest('GET'));

    expect(response.status).toBe(405);
    expect(await response.json()).toEqual({ error: 'Method not allowed' });
    expect(runAccountDeletion).not.toHaveBeenCalled();
  });

  it('refuses a request without an Authorization header', async () => {
    const { handler, runAccountDeletion } = setup();
    const response = await handler(deleteRequest('POST', false));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: 'Missing authorization header',
    });
    expect(runAccountDeletion).not.toHaveBeenCalled();
  });

  it('refuses a token the auth server rejects', async () => {
    const { handler, runAccountDeletion } = setup({
      userLookup: { data: { user: null }, error: new Error('bad token') },
    });
    const response = await handler(deleteRequest('POST'));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'Unauthorized' });
    expect(runAccountDeletion).not.toHaveBeenCalled();
  });

  it('asks for a fresh sign-in when the session is not recent', async () => {
    const { handler, runAccountDeletion, isRecentlyAuthenticated } = setup({
      isRecent: false,
    });
    const response = await handler(deleteRequest('POST'));

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: 'reauth_required' });
    expect(runAccountDeletion).not.toHaveBeenCalled();
    expect(isRecentlyAuthenticated).toHaveBeenCalledWith(AUTH_HEADER, 600);
  });

  it('deletes through the full sequence for a recent email session', async () => {
    const { handler, runAccountDeletion } = setup();
    const response = await handler(deleteRequest('POST'));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true });
    expect(runAccountDeletion).toHaveBeenCalledTimes(1);
  });

  it('answers 500 and leaves the account when the sequence throws', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { handler } = setup({ deletionError: new Error('storage failed') });
    const response = await handler(deleteRequest('POST'));

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: 'Internal server error' });
  });
});
