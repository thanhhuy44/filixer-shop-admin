# Feature structure — canonical layout

Status: **proposal, awaiting review** (baseline `nightly/2026-10-30` @ `cb6288d`)

Source of the rules: branch `feat/feature-example-code`, `src/features/example`
(`index.tsx`, `schema.ts`, `query.ts`, `filter.tsx`, `context/index.tsx`,
`__test__/`). That branch is an **old snapshot** (`ab34aa5`, still carries
`features/sample`, no `schema.ts` in products, no `upload.ts`), so only its
**structure** is used here. No file content is copied from it.

## 1. Canonical layout

```
src/features/<name>/
  index.tsx          page assembly only (imports the views below, no queries)
  schema.ts          zod: URL search params, and form input schemas
  query.ts           queryOptions / mutationOptions factories — single source of truth
  <view>.tsx         page-level views at the feature root (filter.tsx, list.tsx, editor.tsx)
  context/index.tsx  provider + hook; result types are inferred (ReturnType), never re-declared
  components/        reusable sub-components only (sections, dialogs, matrices)
  __test__/          one test file per moved file, same names
```

Rules that make the layout work:

- **`query.ts` is the only place that builds a procedure input.** The route
  loader (SSR prefetch) and the context must call the same factory: oRPC derives
  the query key from the input, so drift means the prefetched entry is never
  read and the page refetches during hydration.
- **`schema.ts` owns the URL contract.** The route uses it as `validateSearch`;
  nothing else re-declares what the URL may contain.
- **Views that belong to one page live at the root**, not under `components/`.
  `components/` is for things a second screen could reuse.
- **Context types are inferred** (`ReturnType<typeof useXListQuery>`), so the
  result type cannot drift from the query.
- **Routes stay thin**: `validateSearch`, `loaderDeps`, `loader` prefetch,
  `component`.
- **Shared hooks live in `src/hooks/`**, never in another feature's folder.

## 2. Hard rules for the refactor (from review)

1. **Move-only**: `git mv` plus import-path edits. No logic changes, no
   behaviour changes inside a move PR.
2. **Invariant after every PR**: `bun run verify` → **35 files / 327 tests**,
   `bun run ui:gate` → **28 files / 226 tests**, `bunx tsc --noEmit` → 0,
   `bun run e2e` and `bun run e2e:stubbed` → **13 passed** each.
   Tests may be moved, never deleted. A lower count is a rollback.
   The invariant is measured in a **dedicated worktree checked out at the PR
   head** — never in the main tree, which sits on `master` and would report on
   the wrong code (that mistake produced a false "collections has no dirty
   guard" finding on 2026-10-31).
3. **One PR per feature**, order small → large: `settings` → `shell` →
   `auth` → `collections` → `products`.
   PRs target the current `nightly/YYYY-MM-DD`, never `master`.
   **A PR touches at most ~15 files.** Above that, split into a move PR and an
   extraction PR for the same feature instead of one large diff.
4. Do not copy file contents from the sample branch.
5. This document is reviewed before any move PR is opened.

## 3. File mapping per feature

### 3.1 `settings`

| current                        | canonical                                                                           |
| ------------------------------ | ----------------------------------------------------------------------------------- |
| `index.tsx`                    | `index.tsx` (already page-only)                                                     |
| `context/index.tsx`            | `context/index.tsx`                                                                 |
| `model.ts`                     | `model.ts` (role labels, invite schema helpers)                                     |
| `components/staff-table.tsx`   | `components/staff-table.tsx` (reusable table)                                       |
| `components/invite-dialog.tsx` | `components/invite-dialog.tsx` (reusable dialog)                                    |
| —                              | `schema.ts` **new**: the invite zod schema currently inlined in `invite-dialog.tsx` |
| `__test__/settings.test.tsx`   | unchanged                                                                           |

Move PR: add `schema.ts` only. Nothing else moves. This is the smallest PR and
proves the invariant.

### 3.2 `shell`

| current                                                       | canonical                                             |
| ------------------------------------------------------------- | ----------------------------------------------------- |
| `nav.ts`, `breadcrumbs.ts`, `guard-state.ts`, `staff-stub.ts` | unchanged (pure models)                               |
| `staff-context.tsx`                                           | `context/index.tsx` (it is the staff provider + hook) |
| `components/*`                                                | unchanged — shell chrome is shared by every screen    |
| `__test__/*`                                                  | unchanged except the staff-context test import        |

No `schema.ts`/`query.ts`: the shell owns no procedure and no URL contract.

### 3.3 `collections`

| current                                      | canonical                                                                              |
| -------------------------------------------- | -------------------------------------------------------------------------------------- |
| `index.tsx`                                  | `index.tsx` (page assembly, no query)                                                  |
| `components/filter-bar.tsx`                  | `filter.tsx`                                                                           |
| `components/list.tsx`                        | `list.tsx`                                                                             |
| `components/rule-builder.tsx`                | `rule-builder.tsx`                                                                     |
| `components/product-picker.tsx`              | `product-picker.tsx`                                                                   |
| `components/form/editor.tsx`                 | `editor-form.tsx` (presentational editor)                                              |
| `editor.tsx`                                 | `editor.tsx` (container: draft, mutations, preview)                                    |
| `context/index.tsx`                          | `context/index.tsx`, now **owning the list query**                                     |
| `model.ts`, `editor-model.ts`, `adapters.ts` | unchanged (see §4)                                                                     |
| route `_authed.admin.collections.tsx`        | thin: `validateSearch` + `loaderDeps` + `loader` prefetch                              |
| —                                            | `schema.ts` **new** (URL contract), `query.ts` **new** (`collectionsListQueryOptions`) |
| `__test__/filter-bar.test.tsx`               | `__test__/filter.test.tsx`                                                             |

Open point for review: the two editor files. `editor.tsx` (container) and
`editor-form.tsx` (view) both live at the root, which is what the rule says, but
the naming is what caused the "two editors" confusion. Proposed: keep both in
the move PR, then a follow-up PR renames `editor-form.tsx` → `editor-view.tsx`
or merges them once the behaviour is frozen.

### 3.4 `products`

| current                                                                                             | canonical                                                                           |
| --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `index.tsx`                                                                                         | `index.tsx` (page assembly)                                                         |
| `components/list.tsx`                                                                               | `list.tsx`                                                                          |
| `components/filter-bar.tsx`                                                                         | `filter.tsx`                                                                        |
| `components/batch-actions.tsx`                                                                      | `batch-actions.tsx`                                                                 |
| `components/form/editor.tsx`                                                                        | `editor.tsx` (page-level view)                                                      |
| `components/form/{general-section,options-section,variant-matrix,media-uploader,sidebar-cards}.tsx` | stay in `components/form/` (editor sections, not page views)                        |
| `components/form/compress.ts`                                                                       | `components/form/compress.ts` (browser-side helper)                                 |
| `hooks/use-unsaved-changes.ts`                                                                      | **`src/hooks/use-unsaved-changes.ts`** (collections imports it cross-feature today) |
| `model.ts`, `editor-model.ts`, `adapters.ts`, `upload.ts`                                           | unchanged (see §4)                                                                  |
| `context/index.tsx`                                                                                 | owns the list query                                                                 |
| route `_authed.admin.products.tsx`                                                                  | thin: `validateSearch` + `loaderDeps` + `loader` prefetch                           |
| —                                                                                                   | `schema.ts` **new** (URL contract: `q`, `status`), `query.ts` **new**               |
| `__test__/editor.test.tsx`                                                                          | unchanged name (it tests the editor view)                                           |

### 3.5 `auth`

| current                       | canonical                                                                                            |
| ----------------------------- | ---------------------------------------------------------------------------------------------------- |
| `index.ts` (barrel)           | `index.tsx` exporting `SignInPage` (page-level view)                                                 |
| `components/sign-in-page.tsx` | folded into `index.tsx` (it _is_ the page)                                                           |
| `components/sign-in-form.tsx` | `components/sign-in-form.tsx` (reusable form)                                                        |
| `model.ts`                    | `model.ts` (error mapping) + `schema.ts` **new** (sign-in zod schema, currently inlined in the form) |
| `__test__/*`                  | renamed with the files, count unchanged                                                              |

## 4. Deliberate exceptions

| file              | why it stays                                                                                                                                                                                                                                    |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `model.ts`        | domain rows, tones and formatters — not a URL or form schema, so `schema.ts` would be a lie                                                                                                                                                     |
| `editor-model.ts` | pure draft/validation model with its own tests; folding it into `schema.ts` would mix a form model with the URL contract                                                                                                                        |
| `adapters.ts`     | maps procedure output to the UI row model. The sample branch needs none because its procedure returns the UI type directly. Where an adapter is a one-line identity map it can be merged into `query.ts` in a **separate** PR, not in a move PR |

## 5. PR plan

| #   | feature       | content                                                                              | invariant check                        |
| --- | ------------- | ------------------------------------------------------------------------------------ | -------------------------------------- |
| 1   | `settings`    | add `schema.ts`, move nothing                                                        | 35/327, 28/226, tsc 0, e2e 13+13       |
| 2   | `shell`       | `staff-context.tsx` → `context/index.tsx`                                            | same                                   |
| 3   | `auth`        | `index.tsx` page, `schema.ts`, form stays                                            | same                                   |
| 4   | `collections` | moves + `schema.ts` + `query.ts` + thin route                                        | same                                   |
| 5   | `products`    | moves + `schema.ts` + `query.ts` + `use-unsaved-changes` → `src/hooks/` + thin route | same                                   |
| 6   | `sample`      | `chore`: delete the template's demo feature                                          | **only PR allowed to lower the count** |

`features/sample` goes **last**. Deleting it first would shift the baseline for
every later PR and make the invariant impossible to compare. Its 3 test files /
6 tests are part of today's totals, so PR 6 states the new baseline measured on
its own head (expected around 32 files / 324 tests and 25 / 220 for `ui:gate`,
but the PR reports the numbers it actually got, not the estimate).

Each PR body states: files moved (old → new), files added, test files renamed,
and the four gate commands with their real output. If any count drops, the PR is
reverted, not patched.

## 6. Questions for review

1. **Move + extraction in one PR, or two?** The convention needs `schema.ts` /
   `query.ts` and a thin route, which is a content change. Proposal: one PR per
   feature with moves _and_ extraction, holding the test counts; a strict
   move-only PR would leave the route logic where it is and need a second PR for
   the same feature.
2. **`adapters.ts`** — keep as a documented exception (§4), or merge into
   `query.ts` in a later PR?
3. **`features/sample`** — the template's leftover demo feature. Removing it is
   not a move; propose a separate `chore` PR after the five above.
