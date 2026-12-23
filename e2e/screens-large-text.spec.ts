import type { Page } from '@playwright/test';
import { seedPlan } from './fixtures/planSeed';
import { seed } from './fixtures/screensSeed';
import { expect, test } from './fixtures/test';

// A contact sheet for iOS Dynamic Type. The app sets
// `html { font: -apple-system-body }` on iOS, so every rem grows with the
// user's text size: 17px by default, 23px at XXXL, 28px at AX1. Chromium
// cannot emulate that, so this forces the root font size instead and renders
// every screen and the main sheets in Greek, the longest strings the app ships.
//
//   npx playwright test e2e/screens-large-text.spec.ts
//
// and open .playwright/screens-large-text/. The pictures are for a person to
// read. The one thing asserted is that nothing reaches past the box that
// holds it, the failure a fixed-width row or a word that cannot wrap produces.
// The output sits outside test-results/ because every Playwright run empties
// that folder. Gitignored output.
const SHOTS = '.playwright/screens-large-text';
const ROOT_FONT_SIZES = [23, 28];
// The new expense and income forms open on today's date, and
// "28 Σεπτεμβρίου 2026" is about as long as a Greek date gets. Their clock is
// pinned to it, so a date field that cannot wrap fails every day of the year,
// not only in the long months. Only theirs, the seed is dated by the real
// clock. A date in the past keeps the mocked session valid.
const LONGEST_GREEK_DATE = new Date('2026-09-28T10:00:00');
const SHEETS_OPENING_ON_TODAY = ['expense-form', 'income-form'];
// Category budgets are a Pro feature, a free account opens the paywall instead.
const SHEETS_AS_PRO = ['plan-category-budgets'];
const PRO_SUBSCRIPTION = {
  id: 'sub-1',
  status: 'active',
  current_period_end: new Date(Date.now() + 86_400_000 * 30).toISOString(),
  cancel_at_period_end: false,
};
// The high-contrast looks only change colours, the panel ring among them, so
// they are rendered to be looked at as much as checked.
const LOOKS = [
  { name: 'light', theme: 'light', contrast: 'no-preference' },
  { name: 'dark', theme: 'dark', contrast: 'no-preference' },
  { name: 'light-contrast', theme: 'light', contrast: 'more' },
  { name: 'dark-contrast', theme: 'dark', contrast: 'more' },
] as const;
const ROUTES = [
  ['today', '/today'],
  ['activity', '/activity'],
  ['plan', '/plan'],
  ['trends', '/trends'],
  ['recurring', '/recurring'],
  ['review', '/review'],
  ['transaction', '/t/exp-1'],
  ['settings', '/settings'],
  ['settings-account', '/settings/account'],
  ['settings-imports', '/settings/imports'],
  ['settings-preferences', '/settings/preferences'],
  ['settings-notifications', '/settings/notifications'],
  ['settings-data', '/settings/data'],
  ['full-plan-start', '/plan/start'],
] as const;

// The same tabs with the full plan switched on, and the screen only it has.
const FULL_PLAN_ROUTES = [
  ['full-plan-today', '/today'],
  ['full-plan', '/plan'],
  ['full-plan-payday', '/plan/payday'],
  ['full-plan-trends', '/trends'],
] as const;
const FULL_PLAN_SHEETS = [
  'full-plan-allocation',
  'full-plan-amount',
  'full-plan-add',
  'full-plan-settings',
  'full-plan-review-bills',
  'full-plan-review-savings',
  'full-plan-expense',
];

// The sheets and dialogs, each opened the way a person would open it.
const SHEETS: [string, string, (app: Page) => Promise<void>][] = [
  [
    'quick-add',
    '/today',
    async (app) => {
      await openQuickAdd(app);
    },
  ],
  [
    'expense-form',
    '/today',
    async (app) => {
      await openQuickAdd(app);
      await app.getByRole('button', { name: 'Περισσότερα' }).click();
    },
  ],
  [
    'income-form',
    '/today',
    async (app) => {
      await app
        .getByRole('button', { name: 'Άνοιγμα μενού ενεργειών' })
        .click();
      await app.getByRole('button', { name: 'Προσθήκη Εσόδου' }).click();
    },
  ],
  [
    'category-manager',
    '/today',
    async (app) => {
      await openQuickAdd(app);
      await app.getByRole('button', { name: 'Περισσότερα' }).click();
      await app.getByRole('combobox', { name: 'Κατηγορία' }).click();
      await app.getByRole('option', { name: 'Διαχείριση κατηγοριών' }).click();
    },
  ],
  [
    'tag-manager',
    '/activity',
    async (app) => {
      await app.getByRole('button', { name: 'Περισσότερες ενέργειες' }).click();
      await app.getByText('Διαχείριση ετικετών').click();
    },
  ],
  [
    'transaction-edit',
    '/t/exp-1',
    async (app) => {
      await app.getByRole('button', { name: 'Επεξεργασία' }).click();
    },
  ],
  [
    'transaction-delete',
    '/t/exp-1',
    async (app) => {
      await app.getByRole('button', { name: 'Διαγραφή' }).click();
    },
  ],
  [
    'settings-feedback',
    '/settings',
    async (app) => {
      await app.getByRole('button', { name: 'Αποστολή σχολίου' }).click();
    },
  ],
  [
    'settings-import',
    '/settings/imports',
    async (app) => {
      await app.getByRole('button', { name: 'Εισαγωγή αρχείου' }).click();
    },
  ],
  [
    'settings-delete-account',
    '/settings/data',
    async (app) => {
      await app.getByRole('button', { name: 'Διαγραφή Λογαριασμού' }).click();
    },
  ],
  [
    'paywall',
    '/settings/account',
    async (app) => {
      await app.getByRole('button', { name: 'Αναβάθμιση σε Pro' }).click();
      const price = app
        .getByRole('dialog')
        .locator('label')
        .filter({ hasText: 'Ετήσια' });
      const button = app.getByRole('button', { name: /δωρεάν δοκιμή/ });
      await expect(button).toBeInViewport({ ratio: 1 });
      // The pinned button must never cover the price it charges.
      await expect
        .poll(async () => {
          const priceBox = await price.boundingBox();
          const buttonBox = await button.boundingBox();

          return (
            null !== priceBox &&
            null !== buttonBox &&
            priceBox.y + priceBox.height <= buttonBox.y
          );
        })
        .toBe(true);
    },
  ],
  [
    'profile-menu',
    '/today',
    async (app) => {
      await app.getByRole('button', { name: 'Άνοιγμα μενού προφίλ' }).click();
    },
  ],
  [
    'activity-filters',
    '/activity',
    async (app) => {
      await app.getByRole('button', { name: 'Φίλτρα' }).click();
    },
  ],
  [
    'activity-filters-picked',
    '/activity',
    async (app) => {
      await app.getByRole('button', { name: 'Φίλτρα' }).click();
      await app
        .getByRole('combobox', {
          name: 'Φιλτράρισμα δραστηριότητας ανά κατηγορία',
        })
        .click();
      await app.getByRole('option', { name: 'Σούπερ μάρκετ' }).click();
    },
  ],
  [
    'plan-category-budgets',
    '/plan',
    async (app) => {
      await app.getByText('Άλλαξε τον προϋπολογισμό').click();
      await app
        .locator('details')
        .getByRole('button', { name: /^(Διαχείριση|Προσθήκη)$/ })
        .click();
    },
  ],
  [
    'plan-adjust-budget',
    '/plan',
    async (app) => {
      await app.getByText('Προσαρμογή προϋπολογισμού').click();
    },
  ],
  [
    'plan-change-budget',
    '/plan',
    async (app) => {
      await app.getByText('Άλλαξε τον προϋπολογισμό').click();
    },
  ],
  [
    'full-plan-allocation',
    '/plan',
    async (app) => {
      await app.getByRole('button', { name: /Summer trip/ }).click();
      await app.getByRole('button', { name: /^Όνομα, λογαριασμός/ }).click();
    },
  ],
  [
    'full-plan-amount',
    '/plan',
    async (app) => {
      await app.getByRole('button', { name: /Car insurance/ }).click();
    },
  ],
  [
    'full-plan-add',
    '/plan',
    async (app) => {
      await app.getByRole('button', { name: 'Προσθήκη αποταμίευσης' }).click();
    },
  ],
  [
    'full-plan-settings',
    '/plan',
    async (app) => {
      await app.getByRole('button', { name: 'Ρυθμίσεις πλάνου' }).click();
    },
  ],
  [
    'full-plan-review-bills',
    '/plan/review',
    async (app) => {
      await continueSetup(app, 1);
    },
  ],
  [
    'full-plan-review-savings',
    '/plan/review',
    async (app) => {
      await continueSetup(app, 2);
    },
  ],
  [
    'full-plan-expense',
    '/today',
    async (app) => {
      await openQuickAdd(app);
      await app.getByRole('button', { name: 'Περισσότερα' }).click();
    },
  ],
  [
    'full-plan-start-bills',
    '/plan/start',
    async (app) => {
      await continueSetup(app, 1);
    },
  ],
  [
    'full-plan-start-savings',
    '/plan/start',
    async (app) => {
      await continueSetup(app, 2);
    },
  ],
  [
    'full-plan-start-result',
    '/plan/start',
    async (app) => {
      await continueSetup(app, 3);
    },
  ],
  [
    'trends-category',
    '/trends',
    async (app) => {
      await app
        .getByRole('button', { name: /Μεταφορές/ })
        .first()
        .click();
    },
  ],
  [
    'trends-month',
    '/trends',
    async (app) => {
      await app
        .getByRole('img', { name: /Δαπάνες σε/ })
        .locator('rect[role="application"]')
        .tap({ position: { x: 80, y: 80 } });
    },
  ],
  [
    'recurring-form',
    '/recurring',
    async (app) => {
      await app
        .getByRole('button', { name: 'Προσθήκη Επαναλαμβανόμενου' })
        .click();
    },
  ],
];

// What onboarding would have saved for someone who set the app up in Greek.
// The mock backend ships English names, and they are user data, not i18n.
const GREEK_CATEGORY_NAMES: Record<string, string> = {
  'cat-groceries': 'Σούπερ μάρκετ',
  'cat-transport': 'Μεταφορές',
  'cat-salary': 'Μισθός',
};

test.use({
  viewport: { width: 393, height: 852 },
  isMobile: true,
  hasTouch: true,
  locale: 'el-GR',
});

for (const rootFontSize of ROOT_FONT_SIZES) {
  for (const look of LOOKS) {
    const shots = `${SHOTS}/el-${rootFontSize}-${look.name}`;

    test.describe(`greek at ${rootFontSize}px, ${look.name}`, () => {
      // On `page`, not `app`, so the landing test stays signed out.
      test.beforeEach(async ({ page }) => {
        await page.emulateMedia({ contrast: look.contrast });
        await page.addInitScript(
          ({ size, themeName }) => {
            localStorage.setItem('i18nextLng', 'el');
            localStorage.setItem('theme', themeName);
            // The CSP blocks an injected <style>, an inline style set from script
            // is allowed.
            document.addEventListener('DOMContentLoaded', () => {
              document.documentElement.style.setProperty(
                'font-size',
                `${size}px`,
                'important',
              );
            });
          },
          { size: rootFontSize, themeName: look.theme },
        );
      });

      for (const [name, path] of ROUTES) {
        test(`screenshot ${name}`, async ({ app, data }) => {
          seedInGreek(data);
          await app.goto(path);
          await app.waitForTimeout(2500);
          await app.screenshot({
            path: `${shots}/${name}.png`,
            fullPage: true,
          });
          expect(await app.evaluate(listSpillingPastTheirBox)).toEqual([]);
          expect(await app.evaluate(listOverlappingText)).toEqual([]);
          expect(await app.evaluate(listCutOrEscapedText)).toEqual([]);
        });
      }

      for (const [name, path] of FULL_PLAN_ROUTES) {
        test(`screenshot ${name}`, async ({ app, data }) => {
          seedInGreek(data);
          seedPlan(data, 'weekly');
          await app.goto(path);
          await app.waitForTimeout(2500);
          await app.screenshot({
            path: `${shots}/${name}.png`,
            fullPage: true,
          });
          expect(await app.evaluate(listSpillingPastTheirBox)).toEqual([]);
          expect(await app.evaluate(listOverlappingText)).toEqual([]);
          expect(await app.evaluate(listCutOrEscapedText)).toEqual([]);
        });
      }

      test('screenshot landing', async ({ page }) => {
        await page.goto('/');
        await page.waitForTimeout(2000);
        await page.screenshot({
          path: `${shots}/landing.png`,
          fullPage: true,
        });
        expect(await page.evaluate(listSpillingPastTheirBox)).toEqual([]);
        expect(await page.evaluate(listOverlappingText)).toEqual([]);
        expect(await page.evaluate(listCutOrEscapedText)).toEqual([]);
      });

      for (const [name, path, open] of SHEETS) {
        test(`screenshot ${name}`, async ({ app, data }) => {
          seedInGreek(data);
          if (SHEETS_OPENING_ON_TODAY.includes(name)) {
            await app.clock.setFixedTime(LONGEST_GREEK_DATE);
          }
          if (SHEETS_AS_PRO.includes(name)) {
            data.subscriptions.push(PRO_SUBSCRIPTION);
          }
          if (FULL_PLAN_SHEETS.includes(name)) {
            seedPlan(data, 'monthly');
          }
          await app.goto(path);
          await app.waitForTimeout(2000);
          await open(app);
          await app.waitForTimeout(900);
          await app.screenshot({
            path: `${shots}/${name}.png`,
          });
          expect(await app.evaluate(listSpillingPastTheirBox)).toEqual([]);
          expect(await app.evaluate(listOverlappingText)).toEqual([]);
          expect(await app.evaluate(listCutOrEscapedText)).toEqual([]);
        });
      }
    });
  }
}

const continueSetup = async (app: Page, times: number) => {
  for (const _step of Array.from({ length: times })) {
    await app.getByRole('button', { name: 'Συνέχεια', exact: true }).click();
  }
};

const openQuickAdd = async (app: Page) => {
  await app.getByRole('button', { name: 'Άνοιγμα μενού ενεργειών' }).click();
  await app.getByRole('button', { name: 'Προσθήκη Εξόδου' }).click();
  await app.waitForTimeout(900);
};

const seedInGreek = (data: Record<string, Record<string, unknown>[]>) => {
  seed(data);
  data.categories.forEach((category) => {
    const greekName = GREEK_CATEGORY_NAMES[category.id as string];
    if (undefined !== greekName) {
      category.name = greekName;
    }
  });
};

// The innermost elements whose right edge reaches past the box that clips
// them, or past the phone, so a failure names the row to fix instead of a
// pixel count. A sideways carousel scrolls on purpose, so anything inside one
// is left alone.
const listSpillingPastTheirBox = () => {
  const isCarousel = (element: Element): boolean => {
    const style = getComputedStyle(element);
    const scrolls = 'auto' === style.overflowX || 'scroll' === style.overflowX;
    const runsSideways =
      style.scrollSnapType.includes('x') ||
      ('flex' === style.display && style.flexDirection.startsWith('row'));

    return scrolls && runsSideways;
  };
  // The right edge an element has to stay inside: its nearest clipping
  // ancestor's, the phone's at the top, none inside a carousel.
  const edgeFor = (element: Element): number => {
    const parent = element.parentElement;
    if (null === parent) {
      return document.documentElement.clientWidth;
    }

    return edgeOfParent(parent);
  };
  const edgeOfParent = (parent: Element): number => {
    if (document.body === parent) {
      return document.documentElement.clientWidth;
    } else if (isCarousel(parent)) {
      return Number.POSITIVE_INFINITY;
    } else if ('visible' !== getComputedStyle(parent).overflowX) {
      return Math.min(parent.getBoundingClientRect().right, edgeFor(parent));
    } else {
      return edgeFor(parent);
    }
  };
  // A control or a row also has to stay inside the panel that holds it. A
  // panel does not clip, so a button wider than its card shows past the edge.
  const panelSelector =
    '.surface-card, .surface-card-flush, .tile, .tile-flush, [role="dialog"]';
  const panelOf = (element: Element) => {
    const parent = element.parentElement;
    if (null === parent) {
      return null;
    }

    return parent.closest(panelSelector);
  };
  // A box between the element and its panel that clips, a progress track
  // around its sliding fill, already keeps what shows inside.
  const isClippedBefore = (element: Element, panel: Element): boolean => {
    const parent = element.parentElement;
    if (null === parent) {
      return false;
    }

    return (
      panel !== parent &&
      ('visible' !== getComputedStyle(parent).overflowX ||
        isClippedBefore(parent, panel))
    );
  };
  const leavesPanel = (element: Element, box: DOMRect) => {
    const panel = panelOf(element);
    if (null === panel) {
      return false;
    }
    const sides = panel.getBoundingClientRect();
    const isOutside = box.left < sides.left - 1 || box.right > sides.right + 1;

    return isOutside && false === isClippedBefore(element, panel);
  };
  const isInsideCarousel = (element: Element) =>
    Number.POSITIVE_INFINITY === edgeFor(element);
  const offenders = [...document.body.querySelectorAll('*')].filter(
    (element) => {
      const box = element.getBoundingClientRect();
      const isSized = 0 < box.width && 0 < box.height;

      return (
        isSized &&
        (box.right > edgeFor(element) + 1 ||
          (false === isInsideCarousel(element) && leavesPanel(element, box)))
      );
    },
  );

  return offenders
    .filter((element) =>
      offenders.every(
        (other) => other === element || false === element.contains(other),
      ),
    )
    .map(
      (element) =>
        `${element.tagName.toLowerCase()} "${(element.textContent ?? '').trim().slice(0, 40)}" ${element.className.toString().slice(0, 60)}`,
    );
};

// Pairs of text that sit on top of each other, the failure a figure set over
// a graphic or a caption pressed against an amount produces. Text is compared
// line box by line box, cut to what its scrolling ancestors let show, and only
// within one layer: the dock and a sheet float over the page on purpose.
const listOverlappingText = () => {
  const layerOf = (element: Element): Element => {
    const parent = element.parentElement;
    if (null === parent) {
      return element;
    }

    return layerOfParent(parent);
  };
  const layerOfParent = (parent: Element): Element => {
    const position = getComputedStyle(parent).position;
    if ('fixed' === position || 'sticky' === position) {
      return parent;
    } else {
      return layerOf(parent);
    }
  };
  const everything = new DOMRect(-1e6, -1e6, 2e6, 2e6);
  const clipOf = (element: Element): DOMRect => {
    const parent = element.parentElement;
    if (null === parent) {
      return everything;
    }

    return clipOfParent(parent);
  };
  const clipOfParent = (parent: Element): DOMRect => {
    const style = getComputedStyle(parent);
    const own = ownClip(parent, style);
    if ('fixed' === style.position || 'sticky' === style.position) {
      return own;
    } else {
      return intersect(own, clipOf(parent));
    }
  };
  const ownClip = (parent: Element, style: CSSStyleDeclaration) => {
    if ('visible' === style.overflow) {
      return everything;
    } else {
      return parent.getBoundingClientRect();
    }
  };
  const intersect = (first: DOMRect, second: DOMRect) => {
    const left = Math.max(first.left, second.left);
    const top = Math.max(first.top, second.top);

    return new DOMRect(
      left,
      top,
      Math.max(0, Math.min(first.right, second.right) - left),
      Math.max(0, Math.min(first.bottom, second.bottom) - top),
    );
  };
  // The ink of each line, not the box around it: a word too long for its
  // column spills out of its box, and that spill is the overlap to find.
  const linesOf = (node: Text, parent: Element) => {
    const range = document.createRange();
    range.selectNodeContents(node);
    const clip = clipOfParent(parent);

    return [...range.getClientRects()]
      .map((line) => intersect(line, clip))
      .filter((line) => 2 < line.width && 2 < line.height);
  };
  const textNodesOf = (element: Element) =>
    [...element.childNodes].filter(
      (node): node is Text =>
        Node.TEXT_NODE === node.nodeType &&
        '' !== (node.textContent ?? '').trim(),
    );
  // A closed <details> keeps its content laid out but hidden, so only what
  // the browser would paint counts.
  const texts: { node: Text; layer: Element; lines: DOMRect[] }[] = [];
  document.body.querySelectorAll('*').forEach((element) => {
    if (element.checkVisibility({ visibilityProperty: true })) {
      textNodesOf(element).forEach((node) => {
        const lines = linesOf(node, element);
        if (0 < lines.length) {
          texts.push({ node, layer: layerOf(element), lines });
        }
      });
    }
  });
  // A line box includes the room the font keeps above and below its letters,
  // which tight leading overlaps by design. Ink collides once more than a
  // third of the shorter line is shared.
  const linesOverlap = (first: DOMRect[], second: DOMRect[]) =>
    first.some((one) =>
      second.some((other) => {
        const shared = intersect(one, other);

        return (
          2 < shared.width &&
          shared.height > Math.min(one.height, other.height) / 3
        );
      }),
    );
  const describe = (node: Text) =>
    `"${(node.textContent ?? '').trim().slice(0, 30)}"`;
  const pairs: string[] = [];
  texts.forEach((first, index) => {
    texts.slice(index + 1).forEach((second) => {
      if (
        first.layer === second.layer &&
        linesOverlap(first.lines, second.lines)
      ) {
        pairs.push(`${describe(first.node)} over ${describe(second.node)}`);
      }
    });
  });

  return pairs;
};

// Text whose ink leaves the control it labels, or is cut off at the side by a
// box that clips it. A label wider than its button is the case this catches:
// shadcn's Button does not wrap, so a long Greek label runs out of both ends.
// An ellipsis is a cut on purpose, and a carousel scrolls on purpose.
const listCutOrEscapedText = () => {
  const controlSelector = 'button, a, [role="button"], [role="tab"]';
  const isCarousel = (element: Element): boolean => {
    const style = getComputedStyle(element);
    const scrolls = 'auto' === style.overflowX || 'scroll' === style.overflowX;
    const runsSideways =
      style.scrollSnapType.includes('x') ||
      ('flex' === style.display && style.flexDirection.startsWith('row'));

    return scrolls && runsSideways;
  };
  // The sides the ink must stay within: the phone, every ancestor that clips
  // sideways, and the control the text labels.
  const sidesFor = (element: Element) => {
    const sides = { left: 0, right: document.documentElement.clientWidth };
    const narrowTo = (box: DOMRect) => {
      sides.left = Math.max(sides.left, box.left);
      sides.right = Math.min(sides.right, box.right);
    };
    const control = element.closest(controlSelector);
    if (null !== control) {
      narrowTo(control.getBoundingClientRect());
    }
    const walk = (current: Element | null): boolean => {
      if (null === current || document.body === current) {
        return true;
      } else if (isCarousel(current)) {
        return false;
      } else if ('visible' !== getComputedStyle(current).overflowX) {
        narrowTo(current.getBoundingClientRect());

        return walk(current.parentElement);
      } else {
        return walk(current.parentElement);
      }
    };

    return { sides, isChecked: walk(element) };
  };
  const textNodesOf = (element: Element) =>
    [...element.childNodes].filter(
      (node): node is Text =>
        Node.TEXT_NODE === node.nodeType &&
        '' !== (node.textContent ?? '').trim(),
    );
  // Screen-reader-only text is clipped to nothing on purpose.
  const isClippedAway = (element: Element | null): boolean => {
    if (null === element) {
      return false;
    }
    const style = getComputedStyle(element);

    return (
      'auto' !== style.clip ||
      'none' !== style.clipPath ||
      isClippedAway(element.parentElement)
    );
  };
  const found: string[] = [];
  document.body.querySelectorAll('*').forEach((element) => {
    const isPainted =
      element.checkVisibility({ visibilityProperty: true }) &&
      false === isClippedAway(element);
    const isEllipsis = 'ellipsis' === getComputedStyle(element).textOverflow;
    if (isPainted && false === isEllipsis) {
      textNodesOf(element).forEach((node) => {
        const { sides, isChecked } = sidesFor(element);
        const range = document.createRange();
        range.selectNodeContents(node);
        const escapes = [...range.getClientRects()].some(
          (line) =>
            0 < line.width &&
            (line.left < sides.left - 1 || line.right > sides.right + 1),
        );
        if (isChecked && escapes) {
          found.push(`"${(node.textContent ?? '').trim().slice(0, 30)}"`);
        }
      });
    }
  });

  return found;
};
