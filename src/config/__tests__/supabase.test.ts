import { beforeEach, describe, expect, it, vi } from 'vitest';

type ClientOptions = { global: { fetch: typeof fetch } };

vi.unmock('@/config/supabase');
const createClient = vi.hoisted(() => vi.fn());
vi.mock('@supabase/supabase-js', () => ({ createClient }));
vi.stubEnv('VITE_SUPABASE_URL', 'https://project.test');
vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'public-key');

const REST_URL = 'https://project.test/rest/v1/expenses';
const mockFetch = vi.fn();

const loadClientFetch = async (): Promise<typeof fetch> => {
  await import('@/config/supabase');
  const [[, , options]] = createClient.mock.calls as [
    [string, string, ClientOptions],
  ];

  return options.global.fetch;
};

const withToken = (token: string): RequestInit => ({
  headers: { Authorization: `Bearer ${token}` },
});

beforeEach(() => {
  vi.resetModules();
  createClient.mockClear();
  localStorage.clear();
  mockFetch.mockReset().mockResolvedValue(new Response('[]'));
  vi.stubGlobal('fetch', mockFetch);
});

describe('supabase fetch', () => {
  it('stops a signed-in request that would go out with the public key', async () => {
    const clientFetch = await loadClientFetch();
    localStorage.setItem('sb-test-auth-token', '{"access_token":"old"}');

    await expect(
      clientFetch(REST_URL, withToken('public-key')),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('sends a request that carries the user token', async () => {
    const clientFetch = await loadClientFetch();
    localStorage.setItem('sb-test-auth-token', '{"access_token":"user"}');

    await clientFetch(REST_URL, withToken('user'));

    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('sends a public request when nobody is signed in', async () => {
    const clientFetch = await loadClientFetch();

    await clientFetch(REST_URL, withToken('public-key'));

    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('leaves the token refresh itself alone', async () => {
    const clientFetch = await loadClientFetch();
    localStorage.setItem('sb-test-auth-token', '{"access_token":"old"}');

    await clientFetch(
      'https://project.test/auth/v1/token',
      withToken('public-key'),
    );

    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('keeps the caller signal and the timeout without AbortSignal.any', async () => {
    const clientFetch = await loadClientFetch();
    vi.stubGlobal('AbortSignal', {
      timeout: () => new AbortController().signal,
    });
    const controller = new AbortController();

    await clientFetch(REST_URL, { signal: controller.signal });
    controller.abort();

    const [[, sent]] = mockFetch.mock.calls as [[string, RequestInit]];
    expect(sent.signal).toMatchObject({ aborted: true });
    vi.unstubAllGlobals();
  });
});
