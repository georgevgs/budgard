// The four bottom-nav tabs, in dock order. Shared because more than one place
// needs to know exactly which routes are tabs — chiefly the keep-alive layout
// that mounts them all and hides the inactive ones.
export const MAIN_TAB_PATHS = [
  '/today',
  '/activity',
  '/plan',
  '/trends',
] as const;

export type MainTabPath = (typeof MAIN_TAB_PATHS)[number];

export const isMainTabPath = (path: string): path is MainTabPath =>
  (MAIN_TAB_PATHS as readonly string[]).includes(path);

type LegacyTabRedirect = { from: string; to: MainTabPath };

// Pre-redesign paths. Old push notifications and home-screen shortcuts still
// point at them, so they keep resolving.
export const LEGACY_TAB_REDIRECTS: readonly LegacyTabRedirect[] = [
  { from: '/expenses', to: '/today' },
  { from: '/income', to: '/activity' },
  { from: '/analytics', to: '/trends' },
  { from: '/review', to: '/activity' },
];

export const LEGAL_PATHS: readonly string[] = [
  '/privacy',
  '/terms',
  '/contact',
];

// Installed PWAs start at `/`, which the signed-in router sends to Today.
export const getInitialTabPathOrNull = (
  pathname: string,
): MainTabPath | null => {
  const legacy = LEGACY_TAB_REDIRECTS.find(
    (redirect) => pathname === redirect.from,
  );

  if ('/' === pathname) {
    return '/today';
  } else if (isMainTabPath(pathname)) {
    return pathname;
  } else if (undefined !== legacy) {
    return legacy.to;
  } else {
    return null;
  }
};

const TAB_OWNED_ROUTES: Record<string, MainTabPath> = {
  '/recurring': '/plan',
};

// The dock and direct-entry Back button must agree on a screen's section.
export const getOwningTab = (path: string): MainTabPath | undefined => {
  if (path.startsWith('/t/')) {
    return '/activity';
  }
  const owner = TAB_OWNED_ROUTES[path];
  if (owner) {
    return owner;
  }

  return MAIN_TAB_PATHS.find(
    (tab) => path === tab || path.startsWith(`${tab}/`),
  );
};

// Where logging a transaction is the screen's own primary action, which is a
// narrower question than "is this a tab". Today and Activity are both views of
// transactions, so "add one" is what you came to do. Plan is where you set a
// budget and wire up recurring items; Trends is a report you read. A floating
// "+ expense" on either is the wrong verb for the screen, and a button that
// means something different depending on where you tapped it is the exact
// inconsistency this list exists to prevent.
const TRANSACTION_ENTRY_PATHS: readonly string[] = ['/today', '/activity'];

export const isTransactionEntryPath = (path: string): boolean =>
  TRANSACTION_ENTRY_PATHS.includes(path);

// A screen you arrived at FROM somewhere, rather than one the dock takes you
// to. Every screen draws its own header, so the way back has to be part of
// that header, and this is what decides whether it gets one. The dock still marks which tab owns the screen
// (see NavTabs); this answers the different question of how you leave.
const SECONDARY_PATHS: readonly string[] = [
  '/recurring',
  '/plan/payday',
  '/plan/start',
  '/plan/review',
  '/settings',
];

export const isSecondaryPath = (path: string): boolean => {
  // Transaction detail is a per-id route, so it cannot be listed literally.
  if (path.startsWith('/t/')) {
    return true;
  }
  if (path.startsWith('/settings/')) {
    return true;
  }

  return SECONDARY_PATHS.includes(path);
};
