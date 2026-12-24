import { lazy, type ComponentType } from 'react';

/**
 * Wraps React.lazy with stale-chunk recovery.
 *
 * After a deploy the service worker may still serve a cached index.html
 * that references old chunk hashes. When the browser requests a chunk that
 * no longer exists, the server returns HTML (Netlify SPA fallback), causing:
 *   TypeError: 'text/html' is not a valid JavaScript MIME type.
 *
 * When this happens, we redirect to the physical reset.html file, which
 * unregisters the service worker, clears all caches, and redirects back to
 * the current page so the browser fetches fresh assets. The .html suffix is
 * important: even an older worker will exclude it from its app-shell route.
 */
const lazyWithRetry = <P>(
  importFn: () => Promise<{ default: ComponentType<P> }>,
): ReturnType<typeof lazy<ComponentType<P>>> =>
  lazy(async () => {
    try {
      return await importFn();
    } catch {
      if (await isServerReachable()) {
        const returnTo = encodeURIComponent(window.location.pathname);
        window.location.replace(`/reset.html?from=${returnTo}`);
      } else {
        await waitForReturn();
        window.location.assign(window.location.href);
      }

      // Never resolves — the page is navigating away
      return new Promise(() => {});
    }
  });

// A HEAD request is never answered by the service worker, its routes only match
// GET.
const isServerReachable = async (): Promise<boolean> => {
  try {
    const response = await fetch('/reset.html', {
      method: 'HEAD',
      cache: 'no-store',
    });

    return response.ok;
  } catch {
    return false;
  }
};

const waitForReturn = (): Promise<void> =>
  new Promise((resolve) => {
    window.addEventListener('online', () => resolve(), { once: true });
    document.addEventListener('visibilitychange', () => {
      if ('visible' === document.visibilityState) {
        resolve();
      }
    });
  });

export { lazyWithRetry };
