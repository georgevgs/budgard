# Plan 016: The public repo ignores secret-shaped files, CI drops its token, and imports refuse oversized files

> **Executor instructions**: Follow this plan step by step. Run every verification command and confirm the expected
> result before the next step. If a STOP condition occurs, stop and report, do not improvise. Never commit, amend,
> push, stash or reset, leave every change uncommitted. Code style follows `~/.agents/AGENTS.md`. When done, update
> this plan's row in `advisor-plans/README.md`, unless a reviewer dispatched you and said they keep the index.
>
> **Drift check (run first)**: `git diff --stat a7c0d91 -- .gitignore .github/workflows netlify.toml src/common/components/csvImport src/locales`

## Status

- **Priority**: P2
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: security
- **Planned at**: commit `a7c0d91`, 2026-12-06

## Why this matters

The GitHub repository is **public**. `.gitignore` lists only `.env`, `.env.local` and three `.env.*.local` names, so
`.env.production` (which Vite loads automatically for builds), `.env.development`, `.dev.vars`, a stray `pg_dump`
output or a key file is one `git add .` from being published. GitHub push protection only knows provider patterns.
CI checkouts keep the job token in `.git/config` while third-party install code runs. There is no `SECURITY.md`
telling a researcher how to report privately. The `Permissions-Policy` header leaves several powerful browser
features at their defaults. And statement import reads any file fully into memory with no size limit, which can
freeze the installed PWA.

## Current state

- `.gitignore:16-21`:

```
# Environment files
.env
.env.local
.env.development.local
.env.test.local
.env.production.local
```

  `.env.e2e` is tracked on purpose (placeholders only) and must stay tracked. `git ls-files` shows no other env, dump
  or key file.
- `.github/workflows/ci.yml` lines 26, 86, 118 and `.github/workflows/security.yml` line 23:
  `- uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1` with no `with:` block. None of the jobs
  push to git afterwards.
- `netlify.toml:99`: `Permissions-Policy = "camera=(), microphone=(), geolocation=(), payment=()"`. Do **not** touch
  the `Content-Security-Policy` line (its hash is rewritten by `plugins/designTokens.ts` and pinned by
  `src/design/tokens.test.ts`).
- Statement import: `src/common/components/csvImport/hooks/useCsvImportFlow.ts:252-267`:

```ts
const loadImportFile = async (
  file: File,
  categories: Category[],
): Promise<LoadOutcome> => {
  if (!isImportableFile(file.name)) {
    return { status: 'rejected', messageKey: 'import.invalidFileType' };
  }

  try {
    const loaded = await readImportFile(file, categories);
    ...
```

  `readImportFile` calls `readFileAsText(file)` (`utils/csvText.ts:72`) with no size check. Rejections are i18n keys
  rendered by the caller. Translations: `src/locales/en/translation.json` object `"import"` (line ~877, key
  `invalidFileType` at ~882) and the same object in `src/locales/el/translation.json`.
  Test file: `src/common/components/csvImport/hooks/__tests__/useCsvImportFlow.test.ts`.
- Receipts already cap size in `src/constants/validations.ts:10`; look at how that constant is written and match it.

## House rules for this change

- New lines: Yoda comparisons (`MAX_IMPORT_FILE_BYTES < file.size`), no ternaries, no `?.`, no `let`.
- Author-time arithmetic is a flat literal with a one-line comment (`const MAX_IMPORT_FILE_BYTES = 10485760; // 10 MiB`),
  not a helper.
- Every user-facing string through `t()`; both locales.
- Do not run prettier on `.md` files. Full rules: `~/.agents/AGENTS.md`.

## Commands you will need

| Purpose | Command | Expected on success |
| --- | --- | --- |
| Install (worktree only) | `bun install --frozen-lockfile` | exit 0 |
| Ignore check | `git check-ignore -v .env.production .env.development .env.staging .dev.vars backup.sql.gz x.dump id.pem x.key x.gpg` | every path printed with a `.gitignore` rule |
| Tracked file stays | `git check-ignore .env.e2e; echo $?` | prints `1` (not ignored) |
| Narrow tests | `bunx vitest run src/common/components/csvImport src/test/invariants/i18nParity.test.ts src/design/tokens.test.ts` | all pass |
| Typecheck / lint / tests | `npm run typecheck && npm run lint && npm run test` | exit 0 |
| House style | `~/.agents/house-style/bin/house-lint` | no findings |

## Scope

**In scope**: `.gitignore`, `.github/workflows/ci.yml`, `.github/workflows/security.yml`, `SECURITY.md` (create),
`netlify.toml` (the `Permissions-Policy` line only), `src/common/components/csvImport/hooks/useCsvImportFlow.ts`,
`src/common/components/csvImport/hooks/__tests__/useCsvImportFlow.test.ts`, `src/locales/en/translation.json`,
`src/locales/el/translation.json`.

**Out of scope**: the CSP line and its hash, action SHAs and versions, repository settings (owner does those by hand),
row-count limits in the parsers.

## Steps

### Step 1: Ignore secret-shaped files

Replace the "Environment files" block in `.gitignore` with:

```
# Environment files. Every variant is private, the e2e placeholders are the
# one tracked exception.
.env*
!.env.e2e
.dev.vars*

# Keys and database dumps
*.pem
*.key
*.p12
*.gpg
*.dump
*.sql.gz
```

**Verify**: both ignore-check commands above give the expected output, and `git status --short` does not show
`.env.e2e` as deleted.

### Step 2: Drop the persisted checkout token

Add to each of the four `actions/checkout` steps:

```yaml
        with:
          persist-credentials: false
```

indented to match the step. Keep the pinned SHA and its comment.

**Verify**: `grep -c "persist-credentials: false" .github/workflows/ci.yml .github/workflows/security.yml` → `3` and `1`.
Then `bunx --yes yaml-lint .github/workflows/*.yml` if it is available offline; otherwise
`node -e "for (const f of ['ci','security']) require('fs').readFileSync('.github/workflows/'+f+'.yml','utf8')"` and
read the diff carefully for indentation.

### Step 3: SECURITY.md

Create `SECURITY.md` at the repo root, short and plain:
- What is in scope: the Budgard web app at budgard.com, its Supabase Edge Functions and database policies in this
  repository.
- How to report: privately through GitHub's "Report a vulnerability" button on the repository's Security tab. Do not
  open a public issue.
- What to expect: an acknowledgement within a few days; please allow time for a fix before disclosure.
- Do not include any email address or personal name.

### Step 4: Wider Permissions-Policy

Change `netlify.toml:99` to:

```
    Permissions-Policy = "camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), hid=(), bluetooth=(), midi=(), display-capture=(), browsing-topics=()"
```

Receipt scanning uses a file input, which does not need the camera permission, so `camera=()` stays.

**Verify**: `bunx vitest run src/design/tokens.test.ts` → pass (the CSP hash check is unaffected).

### Step 5: Refuse oversized import files

In `useCsvImportFlow.ts` add a module constant near the other constants of the file:

```ts
const MAX_IMPORT_FILE_BYTES = 10485760; // 10 MiB, years of bank statements fit well below it
```

and in `loadImportFile`, after the file-type check, return
`{ status: 'rejected', messageKey: 'import.fileTooLarge' }` when `MAX_IMPORT_FILE_BYTES < file.size`. Keep the existing
early-return style of that function (it is old code with the same shape).

Add `"fileTooLarge": "This file is too large to import. Split it into smaller files of up to 10 MB."` under
`import` in the English file, and a natural Greek translation under the same key in the Greek file.

Add a test in `useCsvImportFlow.test.ts` following its existing rejection test for an invalid file type: a `.csv`
`File` whose `size` is over the limit (build it with `Object.defineProperty(file, 'size', { value: 10485761 })`)
is rejected with `import.fileTooLarge` and never read. Break the check and watch it fail, then restore.

**Verify**: narrow tests → all pass.

## Done criteria

- [ ] All verifications above pass; typecheck, lint, test exit 0; house-lint clean; `style-check` run
- [ ] `git status --short` shows only in-scope paths, `.env.e2e` unchanged, nothing committed

## STOP conditions

- `.env.e2e` becomes ignored or shows as deleted.
- A workflow step already has a `with:` block (merge into it instead; if that is unclear, stop).
- `tokens.test.ts` fails after the `netlify.toml` edit.

## Maintenance notes

- Repository settings that only the owner can change are listed in `advisor-plans/README.md` under "Owner actions".
- A future workflow that needs to push must set `persist-credentials: true` on its own checkout.
