import { createClient } from '@supabase/supabase-js';
import { hasStoredSession } from '@/config/storedSession';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// Bound every request so a "server down" that accepts the connection but never
// responds fails fast instead of hanging forever. An aborted read falls back to
// the snapshot cache; an aborted mutation becomes an AbortError, which
// isOfflineError() recognises so the change is saved locally and synced later.
// 15s is generous for the largest reads (full-history stream) yet bounds a
// black-hole server.
const REQUEST_TIMEOUT_MS = 15000;

const REST_PATH = '/rest/v1/';

const fetchWithTimeout: typeof fetch = async (input, init) => {
  if (isMissingUserToken(input, init)) {
    throw new DOMException(
      'Request timed out, the session is not refreshed yet',
      'AbortError',
    );
  }

  return fetch(input, { ...init, signal: withTimeout(init) });
};

// When a token refresh cannot reach the server, supabase-js sends the public
// key instead. The server refuses that as a permission error, and a queued
// expense would be dropped as if it were invalid.
const isMissingUserToken = (
  input: RequestInfo | URL,
  init: RequestInit | undefined,
): boolean => {
  if (readUrl(input).includes(REST_PATH) && hasStoredSession()) {
    const authorization = new Headers(readHeaders(init)).get('authorization');

    return null === authorization || `Bearer ${supabaseKey}` === authorization;
  } else {
    return false;
  }
};

const readUrl = (input: RequestInfo | URL): string => {
  if (input instanceof Request) {
    return input.url;
  } else {
    return input.toString();
  }
};

const readHeaders = (init: RequestInit | undefined): HeadersInit => {
  if (undefined === init || undefined === init.headers) {
    return {};
  } else {
    return init.headers;
  }
};

const withTimeout = (init: RequestInit | undefined): AbortSignal => {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  if (undefined === init || undefined === init.signal || null === init.signal) {
    return timeout;
  } else if ('function' === typeof AbortSignal.any) {
    return AbortSignal.any([init.signal, timeout]);
  } else {
    return mergeSignals([init.signal, timeout]);
  }
};

// iOS 16, the last version for the iPhone 8 and X, has no AbortSignal.any.
const mergeSignals = (signals: AbortSignal[]): AbortSignal => {
  const controller = new AbortController();
  signals.forEach((signal) => {
    const forward = () => controller.abort(signal.reason);
    if (signal.aborted) {
      forward();
    } else {
      signal.addEventListener('abort', forward, { once: true });
    }
  });

  return controller.signal;
};

export const supabase = createClient(supabaseUrl, supabaseKey, {
  global: { fetch: fetchWithTimeout },
});
