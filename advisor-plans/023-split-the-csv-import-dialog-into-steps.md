# Plan 023: Split the CSV import dialog into step components

> **Executor instructions**: Follow this plan step by step. Run every verification command and confirm the expected
> result before the next step. If a STOP condition occurs, stop and report, do not improvise. Never commit, amend,
> push, stash or reset, leave every change uncommitted. Code style follows `~/.agents/AGENTS.md`, the rules that
> matter most here are inlined below. When done, update this plan's row in `advisor-plans/README.md`, unless a
> reviewer dispatched you and said they keep the index.
>
> **Drift check (run first)**: `git diff --stat 9e2e4aa -- src/common/components/csvImport`
> If an in-scope file changed since this plan was written, compare the "Current state" excerpts with the live code.
> A mismatch is a STOP condition.

## Status

- **Priority**: P2
- **Effort**: M
- **Risk**: MED
- **Depends on**: none
- **Category**: tech-debt
- **Planned at**: commit `9e2e4aa`, 2026-12-12

## Why this matters

`CsvImportDialog.tsx` (454 lines) is one component plus thirteen `renderX` helpers that return JSX. The worst,
`renderPreviewStep`, takes 13 positional arguments, and `renderUploadStep` receives `setIsDragging`, a state setter
passed into a helper, which the house rules ban. Positional arguments of this size are where a swapped pair of
callbacks hides, and the drag highlight state lives in the flow hook although nothing but the drop zone reads it.
After this plan each step is a component with typed props, the drop zone owns its own highlight, and the dialog is
about 125 lines. No behaviour, translation key or aria label changes.

## Current state

Files:

- `src/common/components/csvImport/CsvImportDialog.tsx` (454 lines): the dialog shell plus the thirteen helpers.
  Named export `CsvImportDialog`, imported lazily by `src/pages/settings/components/ImportsSection.tsx:9-12` and
  `src/pages/activity/components/ActivityToolsMenu.tsx:20-24` as `module.CsvImportDialog`. Keep that export.
- `src/common/components/csvImport/hooks/useCsvImportFlow.ts` (421 lines): owns the `useReducer` state and every
  handler. It also owns `isDragging` (line 52) and `handleDrop` (lines 88-99), which does `setIsDragging(false)`.
- `src/common/components/csvImport/CsvMappingStep.tsx`: already a component (named export, takes a `t` prop). Out of
  scope, it stays as it is.
- `src/common/components/csvImport/hooks/__tests__/useCsvImportFlow.test.ts`: 19 cases, drives the hook through
  `handleFileInput` at lines 53 and 95.
- No test exists for the dialog or any step. `e2e/statement-import.spec.ts` drives the real dialog: the OFX case
  (`reads an OFX file straight to the preview, with no mapping step`) goes upload to preview, the CSV case goes upload
  to mapping. `e2e/screens-large-text.spec.ts` opens the dialog on its upload step only (`settings-import`).

The dialog body today (`CsvImportDialog.tsx:62-90`):

```tsx
{renderUploadStep(flow.step === 'upload', flow.isDragging, flow.handleDrop, flow.handleFileInput,
  flow.setIsDragging, t)}
{renderMappingStep(flow, t)}
{renderPreviewStep(flow.step === 'preview', flow.validRows, flow.errors, flow.skippedIncomeCount,
  flow.unmatchedCategories, flow.categories, flow.categoryMappings, flow.handleCategoryMapping,
  flow.handleImport, flow.handleBackToMapping, flow.importError, t, defaultCurrency)}
{renderImportingStep(flow.step === 'importing', flow.validRows.length, t)}
```

The hook's drag state and handlers (`useCsvImportFlow.ts:50-52`, `88-109`):

```ts
  // Not import state: a drag hovering the drop zone says nothing about the
  // file being imported, and it must survive a reset.
  const [isDragging, setIsDragging] = useState(false);
  ...
  const handleDrop = useCallback((e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const file = e.dataTransfer.files[0];
      if (file) { handleFile(file); }
  }, [handleFile]);

  const handleFileInput = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) { handleFile(file); }
  }, [handleFile]);
```

Verified: `isDragging` and `setIsDragging` are read nowhere except `CsvImportDialog.tsx` (grep over `src` and `e2e`).
So the drop zone can own the highlight locally. The "must survive a reset" comment is moot: the drop zone unmounts
when the step changes and a drag cannot be in flight over an unmounted zone. A side benefit: today a drag that ends
by closing the dialog (Escape) leaves `isDragging` true in the hook, so the zone shows highlighted on reopening.

The step type is `ImportStep = 'upload' | 'mapping' | 'preview' | 'importing'`
(`utils/importReducer.ts:7`). The flow exposes `step`, `csvPreview` (null until a CSV is read), `validRows`, `errors`,
`skippedIncomeCount`, `unmatchedCategories`, `categories`, `categoryMappings` (`Map<string, string | null>`),
`importError`, and the handlers `handleCategoryMapping(name, id)`, `handleImport`, `handleBackToMapping`.

Behaviours that must survive the move (each one is a branch in the current helpers):

- Upload zone: highlight class `border-primary-ink bg-muted/40` while dragging, else `border-muted-foreground/25`.
  `dragover` calls `preventDefault` and highlights, `dragleave` clears, `drop` calls `preventDefault`, clears the
  highlight and hands the first dropped file up. The file input accepts `.csv,.ofx,.qfx,.qif` and hands the first
  chosen file up.
- Preview: import error banner only when the message is non-empty. Counts line: valid rows always, skipped income
  only when above 0, income rows (rows with `isIncome`) only when above 0, error rows only when above 0. Unmatched
  categories block only when the list is non-empty, each with a select that shows `_skip` when the map has no id (or
  null, or empty) and maps `_skip` back to `null`. Rows table only when there are valid rows, first 50 rows, then a
  note `import.showingFirst` when more than 50. Empty category name prints `-`. Errors list only when there are
  errors, first 10, then `import.moreErrors` with `count: total - 10` when more than 10. Import button disabled with
  zero valid rows.
- Mapping step: only when `step === 'mapping'` and `csvPreview` is not null (otherwise nothing renders).
- Importing step: spinner and `import.importing` with the row count.

Conventions to match:

- A module's sub-components live at `<module>/components/<Name>/<Name>.tsx`: `src/common/components/security/components`
  and `src/pages/plan/components/BudgetGauge/BudgetGauge.tsx`. Default export, `export default Name;` directly under the
  component, small helpers below it, tests in `<Name>/__tests__/`.
- A step switch written as a component with if / else if: `src/pages/landing/components/OtpForm.tsx`.
- A render-or-null child with `isVisible`: `src/common/components/pro/UpgradeDialog.tsx:140-170` (`TrialTerms`).
- The `useTranslation` mock in `src/test/setup.ts` returns the key, so tests assert on keys such as `import.validRows`.
- Component bodies must be braced (`=> { return ...; }`), `src/test/invariants/componentReturn.test.ts` fails the
  build on the implicit form. Every component must stay at or under 150 lines (`componentSize.test.ts`).

## House rules for this change

These apply to every line you write or move. House-lint reads moved lines as new lines, so the old helpers' habits
(`||`, `!x`, `idx`, `e`, `cat`, `=== 0`) must be fixed as you move them.

- Default export in a PascalCase folder, one component per folder, `export default Name;` under the component, small
  helpers below. No `{renderX()}`, no `&&` in JSX, no ternaries, no `?.`, no `let`.
- Conditional rendering: a render-or-null component takes one `isVisible` boolean from the parent, the parent
  branches on plain data. Positive `if (isVisible) { return (...); } else { return null; }`, not an early return.
- Yoda on non-boolean comparisons (`0 < count`, `0 === rows.length`, `'upload' === flow.step`), explicit null and
  empty checks (`null !== value && '' !== value`), never `!value` or `value || fallback` on a string.
- No abbreviations (`event`, `index`, `category`, not `e`, `idx`, `cat`). Named constants for the two limits
  (`PREVIEW_ROW_LIMIT = 50`, `ERROR_LIST_LIMIT = 10`).
- Data down, events up. Props typed data first, then callbacks. A custom input unwraps the event inside, so
  `UploadStep` takes `onFile: (file: File) => void`, never a `DragEvent` or a setter. Never pass a `setX` anywhere.

## Commands you will need

| Purpose | Command | Expected on success |
| --- | --- | --- |
| Install (worktree only) | `bun install --frozen-lockfile` | exit 0 |
| Typecheck | `bun run typecheck` | exit 0 |
| Lint | `bun run lint` | exit 0, 0 warnings |
| Narrow tests | `bun run test -- src/common/components/csvImport` | all pass |
| Invariants | `bun run test -- src/test/invariants/componentSize.test.ts src/test/invariants/componentReturn.test.ts` | all pass |
| All tests | `bun run test` | all pass (baseline 1,743 before your new cases) |
| Build | `bun run build` | exit 0, `git status --short` shows no change to `src/design/tokens.generated.css`, `index.html` or `netlify.toml` |
| Format | `bunx prettier --write <changed files>` then `bun run format:check` | exit 0 |
| Dead code | `npm run knip` and `npm run knip:production` | no findings |
| House style | `~/.agents/house-style/bin/house-lint` | no findings |
| e2e | `bun run test:e2e -- e2e/statement-import.spec.ts e2e/screens-large-text.spec.ts` | all pass, then look at `test-results/` screenshots for `settings-import` |

## Suggested executor toolkit

`new-component` (folder scaffold) and `style-check` before reporting done.

## Scope

**In scope** (the only files you may modify or create):
- `src/common/components/csvImport/CsvImportDialog.tsx`
- `src/common/components/csvImport/hooks/useCsvImportFlow.ts`
- `src/common/components/csvImport/hooks/__tests__/useCsvImportFlow.test.ts` (two call sites only)
- `src/common/components/csvImport/components/UploadStep/UploadStep.tsx` (create)
- `src/common/components/csvImport/components/PreviewStep/PreviewStep.tsx` (create)
- `src/common/components/csvImport/components/ValidRowsTable/ValidRowsTable.tsx` (create)
- `src/common/components/csvImport/components/UnmatchedCategories/UnmatchedCategories.tsx` (create)
- `src/common/components/csvImport/components/ParseErrorsList/ParseErrorsList.tsx` (create)
- `src/common/components/csvImport/components/ImportingStep/ImportingStep.tsx` (create)
- `src/common/components/csvImport/components/UploadStep/__tests__/UploadStep.test.tsx` (create)
- `src/common/components/csvImport/components/PreviewStep/__tests__/PreviewStep.test.tsx` (create)

**Out of scope** (do not touch, even though they look related):
- `CsvMappingStep.tsx`: already a component. It still takes a `t` prop and has a named export, converting it is a
  separate change.
- Moving `CsvImportDialog.tsx` into its own folder or making it a default export: that changes the two lazy importers.
- `utils/*`, `importReducer.ts`, locales (`src/locales/*`), `ImportsSection.tsx`, `ActivityToolsMenu.tsx`.
- Fixing old style in `useCsvImportFlow.ts` outside the lines this plan removes (`e.target.files?.[0]` disappears
  with `handleFileInput`, nothing else there changes).

## Steps

### Step 1: Record the translation keys and class strings of the old file

Before editing anything, save the facts you will compare against. Run from the repo root:

```
git show HEAD:src/common/components/csvImport/CsvImportDialog.tsx | grep -o "t('[^']*'" | sort -u > /tmp/csv-keys-before.txt
git show HEAD:src/common/components/csvImport/CsvImportDialog.tsx | grep -o 'className="[^"]*"' | sort -u > /tmp/csv-classes-before.txt
wc -l /tmp/csv-keys-before.txt /tmp/csv-classes-before.txt
```

(If `/tmp` is not writable use the session scratchpad.) Expect 23 key lines and 48 class lines. You use
these in Step 7.

**Verify**: both files exist and are non-empty.

### Step 2: Create `UploadStep`

Create `src/common/components/csvImport/components/UploadStep/UploadStep.tsx`:

```tsx
import { useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import { useTranslation } from 'react-i18next';
import Upload from 'lucide-react/dist/esm/icons/upload';
import { Button } from '@/common/ui/button';
import { cn } from '@/constants/utils';

type UploadStepProps = {
  onFile: (file: File) => void;
};

const UploadStep = ({ onFile }: UploadStepProps) => {
  const { t } = useTranslation();
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = (files: FileList | null) => {
    if (null !== files && 0 < files.length) {
      onFile(files[0]);
    }
  };

  const handleDragOver = (event: DragEvent) => {
    event.preventDefault();
    setIsDragging(true);
  };

  const handleDrop = (event: DragEvent) => {
    event.preventDefault();
    setIsDragging(false);
    handleFiles(event.dataTransfer.files);
  };

  const handleFileInput = (event: ChangeEvent<HTMLInputElement>) => {
    handleFiles(event.target.files);
  };

  return (
    <div
      className={cn(
        'border-2 border-dashed rounded-lg p-6 sm:p-8 text-center transition-colors mb-4',
        getDropZoneClassName(isDragging),
      )}
      onDragOver={handleDragOver}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
    >
      <Upload className="h-10 w-10 mx-auto mb-4 text-muted-foreground" />
      <p className="text-sm text-muted-foreground mb-2">
        {t('import.dropzone')}
      </p>
      <p className="text-xs text-muted-foreground mb-4">
        {t('import.formatHint')}
      </p>
      <label>
        <input
          type="file"
          accept=".csv,.ofx,.qfx,.qif"
          onChange={handleFileInput}
          className="hidden"
        />
        <Button variant="secondary" asChild>
          <span>{t('import.selectFile')}</span>
        </Button>
      </label>
    </div>
  );
};

export default UploadStep;

const getDropZoneClassName = (isDragging: boolean): string => {
  if (isDragging) {
    return 'border-primary-ink bg-muted/40';
  } else {
    return 'border-muted-foreground/25';
  }
};
```

`onDragLeave={() => setIsDragging(false)}` calls this component's own state setter in its own handler, which is fine.
The hook is not touched yet, so nothing else changes in this step.

**Verify**: `bun run typecheck` → exit 0 (the file is unused, that is fine for now).

### Step 3: Create the preview step and its three sub-components

Each file below keeps the old markup and classes verbatim. Only the mechanics change (props instead of positional
arguments, `useTranslation` instead of a `t` argument, house-rule fixes).

**3a. `ValidRowsTable/ValidRowsTable.tsx`**. Replaces `renderValidRowsTable` and `renderMoreRowsNote`
(`CsvImportDialog.tsx:263-329`):

```tsx
import { useTranslation } from 'react-i18next';
import { formatCurrency } from '@/constants/utils';
import type { ParsedExpenseRow } from '@/common/components/csvImport/utils/csvTypes';

type ValidRowsTableProps = {
  isVisible: boolean;
  rows: ParsedExpenseRow[];
  currency: string;
};

const ValidRowsTable = ({ isVisible, rows, currency }: ValidRowsTableProps) => {
  const { t } = useTranslation();

  if (isVisible) {
    return (
      <div className="flex flex-col">
        <p className="text-sm font-medium mb-2">{t('import.preview')}</p>
        <div className="overflow-auto border rounded-md max-h-64">
          <table className="w-full text-sm">
            <thead className="bg-muted sticky top-0">
              <tr>
                <th className="px-2 py-1 text-left font-medium">{t('expenses.date')}</th>
                <th className="px-2 py-1 text-left font-medium">{t('expenses.description')}</th>
                <th className="px-2 py-1 text-left font-medium">{t('expenses.category')}</th>
                <th className="px-2 py-1 text-right font-medium">{t('expenses.amount')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, PREVIEW_ROW_LIMIT).map((row, index) => (
                <tr key={`${row.date}-${row.description}-${index}`} className="border-t">
                  <td className="px-2 py-1">{row.date}</td>
                  <td className="px-2 py-1 truncate max-w-[150px]">{row.description}</td>
                  <td className="px-2 py-1 truncate max-w-[100px]">{getCategoryLabel(row.categoryName)}</td>
                  <td className="px-2 py-1 text-right">{formatCurrency(row.amount, currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <MoreRowsNote isVisible={PREVIEW_ROW_LIMIT < rows.length} total={rows.length} />
        </div>
      </div>
    );
  } else {
    return null;
  }
};

export default ValidRowsTable;

const PREVIEW_ROW_LIMIT = 50;

const getCategoryLabel = (categoryName: string): string => {
  if ('' === categoryName) {
    return '-';
  } else {
    return categoryName;
  }
};

const MoreRowsNote = ({ isVisible, total }: { isVisible: boolean; total: number }) => {
  const { t } = useTranslation();

  if (isVisible) {
    return (
      <p className="text-xs text-muted-foreground text-center py-2">
        {t('import.showingFirst', { shown: PREVIEW_ROW_LIMIT, total })}
      </p>
    );
  } else {
    return null;
  }
};
```

Prettier will reflow the long lines in the table, run it in Step 7.

**3b. `UnmatchedCategories/UnmatchedCategories.tsx`**. Replaces `renderUnmatchedCategories` and
`parseCategoryMapValue` (`CsvImportDialog.tsx:121-127`, `215-261`):

```tsx
import { useTranslation } from 'react-i18next';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/common/ui/select';
import type { Category } from '@/types/Category';

type UnmatchedCategoriesProps = {
  isVisible: boolean;
  names: string[];
  categories: Category[];
  categoryMappings: Map<string, string | null>;
  onCategoryMap: (name: string, id: string | null) => void;
};

const UnmatchedCategories = ({
  isVisible,
  names,
  categories,
  categoryMappings,
  onCategoryMap,
}: UnmatchedCategoriesProps) => {
  const { t } = useTranslation();

  if (isVisible) {
    return (
      <div className="space-y-2">
        <p className="text-sm font-medium">{t('import.unmatchedCategories')}</p>
        <div className="space-y-2 max-h-32 overflow-y-auto">
          {names.map((name) => (
            <div key={name} className="flex items-center gap-2">
              <span className="text-sm flex-1 truncate">{name}</span>
              <Select
                value={getSelectValue(categoryMappings, name)}
                onValueChange={(value) =>
                  onCategoryMap(name, parseCategoryMapValue(value))
                }
              >
                <SelectTrigger
                  className="w-40"
                  aria-label={t('import.mapCategoryTo', { name })}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={SKIP_VALUE}>{t('import.skipCategory')}</SelectItem>
                  {categories.map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      {category.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ))}
        </div>
      </div>
    );
  } else {
    return null;
  }
};

export default UnmatchedCategories;

const SKIP_VALUE = '_skip';

const getSelectValue = (
  categoryMappings: Map<string, string | null>,
  name: string,
): string => {
  const categoryId = categoryMappings.get(name);

  if (undefined !== categoryId && null !== categoryId && '' !== categoryId) {
    return categoryId;
  } else {
    return SKIP_VALUE;
  }
};

const parseCategoryMapValue = (value: string): string | null => {
  if (SKIP_VALUE === value) {
    return null;
  } else {
    return value;
  }
};
```

**3c. `ParseErrorsList/ParseErrorsList.tsx`**. Replaces `renderErrorsList` and `renderMoreErrorsNote`
(`CsvImportDialog.tsx:331-370`). Same pattern: `isVisible`, `errors: CsvParseError[]`, `ERROR_LIST_LIMIT = 10`,
`errors.slice(0, ERROR_LIST_LIMIT)`, inline `MoreErrorsNote({ isVisible, total })` rendering
`t('import.moreErrors', { count: total - ERROR_LIST_LIMIT })`. Keep the markup, the `X` icon import
(`lucide-react/dist/esm/icons/x`), `key={error.rowNumber}`, and the row text exactly:
`{t('import.errorRow', { row: error.rowNumber })}:{' '}{t(error.messageKey, error.messageParams)}`.
Wrapper outer `div className="space-y-2"`, heading `<p className="text-sm font-medium text-destructive-ink">` with
`t('import.errors')`, list `div className="max-h-24 overflow-y-auto space-y-1"`.

**3d. `PreviewStep/PreviewStep.tsx`**. Replaces `renderPreviewStep`, `renderSkippedCount`, `renderIncomeCount`,
`renderErrorCount`, `renderImportErrorBanner`:

```tsx
import { useTranslation } from 'react-i18next';
import AlertCircle from 'lucide-react/dist/esm/icons/alert-circle';
import CheckCircle2 from 'lucide-react/dist/esm/icons/check-circle-2';
import { Button } from '@/common/ui/button';
import ParseErrorsList from '@/common/components/csvImport/components/ParseErrorsList/ParseErrorsList';
import UnmatchedCategories from '@/common/components/csvImport/components/UnmatchedCategories/UnmatchedCategories';
import ValidRowsTable from '@/common/components/csvImport/components/ValidRowsTable/ValidRowsTable';
import type {
  CsvParseError,
  ParsedExpenseRow,
} from '@/common/components/csvImport/utils/csvTypes';
import type { Category } from '@/types/Category';

type PreviewStepProps = {
  validRows: ParsedExpenseRow[];
  errors: CsvParseError[];
  skippedIncomeCount: number;
  unmatchedCategories: string[];
  categories: Category[];
  categoryMappings: Map<string, string | null>;
  importError: string | null;
  currency: string;
  onCategoryMap: (name: string, id: string | null) => void;
  onImport: () => void;
  onBack: () => void;
};

const PreviewStep = ({
  validRows,
  errors,
  skippedIncomeCount,
  unmatchedCategories,
  categories,
  categoryMappings,
  importError,
  currency,
  onCategoryMap,
  onImport,
  onBack,
}: PreviewStepProps) => {
  const { t } = useTranslation();
  const incomeRowCount = validRows.filter((row) => row.isIncome).length;
  const hasImportError = null !== importError && '' !== importError;

  return (
    <div className="flex flex-col space-y-4 pb-4">
      <ImportErrorBanner isVisible={hasImportError} message={importError} />
      <div className="flex flex-wrap gap-4">
        <div className="flex items-center gap-2 text-sm">
          <CheckCircle2 className="h-4 w-4 text-income-ink" />
          <span>{t('import.validRows', { count: validRows.length })}</span>
        </div>
        <SkippedIncomeCount isVisible={0 < skippedIncomeCount} count={skippedIncomeCount} />
        <IncomeRowCount isVisible={0 < incomeRowCount} count={incomeRowCount} />
        <ErrorRowCount isVisible={0 < errors.length} count={errors.length} />
      </div>
      <UnmatchedCategories
        isVisible={0 < unmatchedCategories.length}
        names={unmatchedCategories}
        categories={categories}
        categoryMappings={categoryMappings}
        onCategoryMap={onCategoryMap}
      />
      <ValidRowsTable isVisible={0 < validRows.length} rows={validRows} currency={currency} />
      <ParseErrorsList isVisible={0 < errors.length} errors={errors} />
      <div className="flex gap-2 justify-end pt-2 border-t">
        <Button variant="secondary" onClick={onBack}>
          {t('import.back')}
        </Button>
        <Button onClick={onImport} disabled={0 === validRows.length}>
          {t('import.importButton', { count: validRows.length })}
        </Button>
      </div>
    </div>
  );
};

export default PreviewStep;
```

Below the default export add four small inline components, each `useTranslation()` at the top, each
`if (isVisible) { return (...); } else { return null; }`, markup copied from the old helpers:

- `ImportErrorBanner({ isVisible, message }: { isVisible: boolean; message: string | null })`: the old banner
  (`div className="flex items-center gap-2 p-3 rounded-md bg-tile border border-tile-ring"`, `AlertCircle` with
  `className="h-4 w-4 text-destructive-ink shrink-0"`, `<p className="text-sm text-destructive-ink">{message}</p>`).
  No `t` needed there, so no `useTranslation` call in this one.
- `SkippedIncomeCount({ isVisible, count })`: `div className="flex items-center gap-2 text-sm text-muted-foreground"`
  with `<span>{t('import.skippedIncome', { count })}</span>`.
- `IncomeRowCount({ isVisible, count })`: `div className="flex items-center gap-2 text-sm text-income-ink"` with
  `<span>{t('import.incomeRows', { count })}</span>`.
- `ErrorRowCount({ isVisible, count })`: `div className="flex items-center gap-2 text-sm"` with
  `<AlertCircle className="h-4 w-4 text-destructive-ink" />` and `<span>{t('import.errorRows', { count })}</span>`.

**Verify**: `bun run typecheck` → exit 0.

### Step 4: Create `ImportingStep`

`src/common/components/csvImport/components/ImportingStep/ImportingStep.tsx`:

```tsx
import { useTranslation } from 'react-i18next';
import Loader2 from 'lucide-react/dist/esm/icons/loader-2';

type ImportingStepProps = {
  rowCount: number;
};

const ImportingStep = ({ rowCount }: ImportingStepProps) => {
  const { t } = useTranslation();

  return (
    <div className="py-8 text-center pb-4">
      <Loader2 className="h-10 w-10 mx-auto mb-4 text-muted-foreground animate-spin" />
      <p className="text-sm text-muted-foreground">
        {t('import.importing', { count: rowCount })}
      </p>
    </div>
  );
};

export default ImportingStep;
```

**Verify**: `bun run typecheck` → exit 0.

### Step 5: Make the flow hook hand up a file, and drop the drag state from it

In `src/common/components/csvImport/hooks/useCsvImportFlow.ts`:

1. Change `import { useState, useCallback, useReducer } from 'react';` to
   `import { useCallback, useReducer } from 'react';`.
2. Delete the three-line comment and `const [isDragging, setIsDragging] = useState(false);` (lines 50-52).
3. Delete `handleDrop` and `handleFileInput` (lines 88-109).
4. In the returned object delete `isDragging`, `setIsDragging`, `handleDrop`, `handleFileInput`, and add
   `handleFile` (already defined at line 61, now exposed).

In `src/common/components/csvImport/hooks/__tests__/useCsvImportFlow.test.ts` replace the two calls
`result.current.handleFileInput({ target: { files: [file] } } as never)` (line 53, inside `dropFile`) and
`flow.current.handleFileInput({ target: { files: [file] } } as never)` (line 95) with
`result.current.handleFile(file)` and `flow.current.handleFile(file)`. Keep them inside their `act(async () => ...)`.
Update the comment above `dropFile` to `// Drives the flow the way the dialog does: by handing it a file.`

The dialog is now broken until Step 6, so do not run the full typecheck between these two steps.

**Verify**: `bun run test -- src/common/components/csvImport/hooks` → 19 pass.

### Step 6: Rewrite the dialog

In `CsvImportDialog.tsx` delete everything from `const renderMappingStep` (line 99) to the end of the file, and the
imports that only the helpers used (`Upload`, `Loader2`, `AlertCircle`, `CheckCircle2`, `X`, `TranslateFunction`,
`Select*`, `Button`, `Category`, `cn`, `formatCurrency`, `CsvParseError`, `ParsedExpenseRow`). Replace the four helper
calls in the JSX (lines 62-90) with one `<ImportStep flow={flow} currency={defaultCurrency} />`. `useTranslation` stays
for the title. Add the imports for the five new default exports. Below the dialog add:

```tsx
type CsvFlow = ReturnType<typeof useCsvImportFlow>;

type ImportStepProps = {
  flow: CsvFlow;
  currency: string;
};

const ImportStep = ({ flow, currency }: ImportStepProps) => {
  const { t } = useTranslation();

  if ('upload' === flow.step) {
    return <UploadStep onFile={flow.handleFile} />;
  } else if ('mapping' === flow.step && null !== flow.csvPreview) {
    return (
      <CsvMappingStep
        csvPreview={flow.csvPreview}
        columnMapping={flow.columnMapping}
        shouldSkipIncome={flow.shouldSkipIncome}
        updateColumnMapping={flow.updateColumnMapping}
        setShouldSkipIncome={flow.setShouldSkipIncome}
        onBack={flow.resetState}
        onContinue={flow.handleProceedToPreview}
        t={t}
      />
    );
  } else if ('preview' === flow.step) {
    return (
      <PreviewStep
        validRows={flow.validRows}
        errors={flow.errors}
        skippedIncomeCount={flow.skippedIncomeCount}
        unmatchedCategories={flow.unmatchedCategories}
        categories={flow.categories}
        categoryMappings={flow.categoryMappings}
        importError={flow.importError}
        currency={currency}
        onCategoryMap={flow.handleCategoryMapping}
        onImport={flow.handleImport}
        onBack={flow.handleBackToMapping}
      />
    );
  } else if ('importing' === flow.step) {
    return <ImportingStep rowCount={flow.validRows.length} />;
  } else {
    return null;
  }
};
```

The last `else` is the old `mapping` with no `csvPreview` case, which rendered nothing. Leave the rest of the dialog
(the `Dialog`, drag handle, scroll container, `DialogHeader`) exactly as it is.

**Verify**: `bun run typecheck` → exit 0 and `bun run lint` → 0 errors, 0 warnings.

### Step 7: Prove nothing user-visible moved

Compare against Step 1's files:

```
cat src/common/components/csvImport/CsvImportDialog.tsx src/common/components/csvImport/components/*/*.tsx | grep -o "t('[^']*'" | sort -u | diff /tmp/csv-keys-before.txt -
cat src/common/components/csvImport/CsvImportDialog.tsx src/common/components/csvImport/components/*/*.tsx | grep -o 'className="[^"]*"' | sort -u | diff /tmp/csv-classes-before.txt -
```

Expected: the key diff is empty (the title key stays in the dialog). The class diff shows only lines removed that
were inside the old `cn(...)` call, which used single-quoted strings and are not in the double-quote grep, so it
should also be empty. Any key or class that is only on the `<` side means you dropped something, restore it.

Then run `bunx prettier --write` on every file you created or changed.

**Verify**: both diffs print nothing; `bun run format:check` → exit 0.

### Step 8: Add tests for the two steps with unpinned branches

No test pins the drop zone, the preview counts, the 50 and 10 row caps, or the `_skip` mapping. Add:

**`UploadStep/__tests__/UploadStep.test.tsx`** (RTL `render`, `fireEvent`, `vi.fn()` for `onFile`):

1. `highlights the zone while a file is dragged over and clears it on leave`: `fireEvent.dragOver(zone)` then expect
   the class list to contain `border-primary-ink`, `fireEvent.dragLeave(zone)` then expect `border-muted-foreground/25`.
   Get the zone as `container.firstElementChild as HTMLElement`.
2. `hands the first dropped file up, clears the highlight and takes over the drop`: dragOver, then
   `const wasNotPrevented = fireEvent.drop(zone, { dataTransfer: { files: [file] } })`. Expect `onFile` called once
   with `file`, `wasNotPrevented` to be `false`, and the highlight class gone.
3. `ignores a drop that carries no file`: `dataTransfer: { files: [] }`, expect `onFile` not called.
4. `hands up the file chosen through the input`: `fireEvent.change(container.querySelector('input[type="file"]') as
   HTMLInputElement, { target: { files: [file] } })`, expect `onFile` called with `file`. Also assert the input's
   `accept` is `.csv,.ofx,.qfx,.qif`.

**`PreviewStep/__tests__/PreviewStep.test.tsx`**. Build rows with a `makeRow(overrides)` fixture
(`{ date: '2026-08-01', description: 'Coffee', categoryName: 'Food', amount: 3.5, rowNumber: 2, isIncome: false }`) and
a `renderStep(overrides)` helper that supplies every prop with `vi.fn()` callbacks. Cases:

1. `shows only the counts that are above zero`: with `skippedIncomeCount: 0` and no income rows and no errors,
   `import.skippedIncome`, `import.incomeRows`, `import.errorRows` are absent and `import.validRows` is present. With
   `skippedIncomeCount: 2`, one `isIncome` row and one error they all appear.
2. `shows the import error only when it has text`: `importError: 'Failed'` shows `Failed`, `''` and `null` render
   no alert text (`queryByText('Failed')` is null for the latter two).
3. `lists the first 50 rows and says there are more`: 51 rows gives `getAllByRole('row')` length 51 (header plus 50) and
   `import.showingFirst` present, 50 rows gives no note.
4. `prints a dash for a row with no category and formats the amount in the currency`: row with `categoryName: ''`
   shows `-`, amount `3.5` with `currency: 'EUR'` shows `3,50€`.
5. `lists the first 10 parse errors and counts the rest`: 11 errors give `getAllByText(/import\.errorRow:/)` length 10 and
   `import.moreErrors` present, 10 errors give no `import.moreErrors`.
6. `disables the import button when nothing is valid and wires both buttons`: `validRows: []` gives a disabled
   `import.importButton` button, with one row clicking it calls `onImport` and clicking `import.back` calls `onBack`.
7. `maps a skipped category back to null`: mock the select module the way
   `src/pages/today/components/__tests__/ProfileMenu.test.tsx` mocks `dropdown-menu`:

```tsx
vi.mock('@/common/ui/select', () => ({
  Select: ({ value, onValueChange }: { value: string; onValueChange: (value: string) => void }) => (
    <div>
      <span data-testid="current-value">{value}</span>
      <button type="button" onClick={() => onValueChange('_skip')}>pick skip</button>
      <button type="button" onClick={() => onValueChange('cat-1')}>pick category</button>
    </div>
  ),
  SelectTrigger: () => null,
  SelectValue: () => null,
  SelectContent: () => null,
  SelectItem: () => null,
}));
```

   With `unmatchedCategories: ['Gym']` and an empty `categoryMappings`, `current-value` reads `_skip`. Clicking
   `pick skip` calls `onCategoryMap('Gym', null)`, clicking `pick category` calls `onCategoryMap('Gym', 'cat-1')`.
   With `categoryMappings: new Map([['Gym', 'cat-1']])` `current-value` reads `cat-1`.

**Break-check each case**, then restore: in `UploadStep` remove `setIsDragging(false)` from `handleDrop` (case 2
fails), remove `event.preventDefault()` from `handleDrop` (case 2 fails), change `0 < files.length` to `true` (case 3
fails). In the preview components change `PREVIEW_ROW_LIMIT` to 51 (case 3 fails), change `ERROR_LIST_LIMIT` to 11
(case 5 fails), swap `0 === validRows.length` for `false` (case 6 fails), make `parseCategoryMapValue` return `value`
always (case 7 fails). A case that still passes against the broken line is worthless, fix or drop it.

**Verify**: `bun run test -- src/common/components/csvImport` → all pass (19 hook cases plus the new ones).

### Step 9: Full gates and e2e

Run, in this order: `bun run typecheck`, `bun run lint`, `bun run test` (all pass, baseline 1,743 plus your new cases),
`bun run build` (then `git status --short`: no change to `src/design/tokens.generated.css`, `index.html`,
`netlify.toml`), `bun run format:check`, `npm run knip`, `npm run knip:production`,
`~/.agents/house-style/bin/house-lint`. Fix every house-lint finding on the moved lines (the usual ones here are
`!value`, `||` on a string and `=== 0`, all removed in the code above).

Run the e2e in the background, it is slow: `bun run test:e2e -- e2e/statement-import.spec.ts e2e/screens-large-text.spec.ts`.
`statement-import.spec.ts` drives upload to preview (OFX) and upload to mapping (CSV) through the real dialog, so it
pins the step wiring. `screens-large-text.spec.ts` renders the upload step of the dialog (`settings-import`) in Greek
at 23px and 28px: open its screenshot under `test-results/` and check the drop zone is unchanged, no spill, no
overlap. The preview and importing steps have no screenshot test anywhere, the class diff in Step 7 is the guard for
those.

**Verify**: all commands exit 0, e2e all pass.

## Test plan

- Existing pins that must stay green and unmodified in intent: the 19 `useCsvImportFlow` cases (only the way a file is
  handed in changed), `e2e/statement-import.spec.ts` (OFX to preview, CSV to mapping), `componentSize.test.ts`,
  `componentReturn.test.ts`.
- New: `UploadStep.test.tsx` (4 cases), `PreviewStep.test.tsx` (7 cases), each break-checked as listed in Step 8.
- Not unit tested, on purpose: `CsvMappingStep` (unchanged) and `ImportingStep` (a spinner and one string).

## Done criteria

All must hold:

- [ ] `bun run typecheck` exits 0, `bun run lint` 0 warnings
- [ ] `bun run test` passes, the 11 new cases exist and were break-checked
- [ ] `CsvImportDialog.tsx` has no function whose name starts with `render`, and none takes `t` as an argument
- [ ] `grep -rn "isDragging\|setIsDragging" src/common/components/csvImport` shows only `UploadStep.tsx`
- [ ] Step 7 key and class diffs print nothing
- [ ] `bun run build` clean, `npm run knip` and `npm run knip:production` report nothing
- [ ] `~/.agents/house-style/bin/house-lint` reports no findings
- [ ] `bun run test:e2e -- e2e/statement-import.spec.ts e2e/screens-large-text.spec.ts` passes
- [ ] `style-check` skill run, "Clean." or every fix listed
- [ ] `git status --short` shows only in-scope paths, nothing committed (`git log -1 --format=%h` is still the
      starting SHA)
- [ ] `advisor-plans/README.md` row updated, unless the reviewer keeps the index

## STOP conditions

Stop and report, do not improvise, if:

- The code at "Current state" does not match the excerpts (for example `isDragging` is now read somewhere else).
- A step's verification fails twice after a reasonable fix.
- A translation key or class string is missing from the Step 7 diff and you cannot see where it went.
- The fix seems to need `CsvMappingStep.tsx`, a locale file or the lazy importers.
- Radix `Select` cannot be rendered or mocked as shown (case 7), do not edit `src/common/ui/`, report it.
- A house-lint finding looks wrong. Name the rule and stop, never bypass it.
- `bun run build` changes `src/design/tokens.generated.css`, `index.html` or `netlify.toml`.

## Maintenance notes

- `CsvMappingStep` still takes `t` as a prop and has a named export. Converting it is the obvious follow-up, it is
  left out so this plan stays one reviewable shape.
- `CsvImportDialog` keeps its named export because two lazy importers use `module.CsvImportDialog`. Moving it into a
  folder with a default export means editing both importers.
- A reviewer should look hardest at `ImportStep` (the branch order and the mapping-needs-preview guard) and at the
  Step 7 diffs. The reducer, parsing and writing code is untouched.
- Dropping the `must survive a reset` comment is deliberate: it is true only while the highlight lives in the hook.
