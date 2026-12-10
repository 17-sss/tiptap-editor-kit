# HANDOFF

## Metadata

- Project: tiptap-editor
- Project ID: tiptap-editor
- Repo Root: .
- Branch: main
- Last Updated: 2026-12-10
- Updated By: Codex

## TL;DR

- `tiptap-editor` is a single-package, source-copy CLI and React + Tiptap editor template. A consumer can be a standalone React app or an app in a monorepo.
- Generated code is standalone and consumer-owned, with local icons, scoped native CSS, local labels, and explicit runtime dependencies.
- The current scope is the template and its installation and browser checks. Adoption in another repository is a separate task.

## Current Objective

- Keep the generated editor portable, predictable, and easy to modify inside consumer projects.
- Preserve repeatable verification of private Git installation and browser interactions.

## Current State

### Done

- `tiptap-editor add` copies `templates/tiptap-editor` into a consumer project.
- The CLI adds missing dependencies to the closest applicable `package.json` without running an install command.
- Dry-run, overwrite, nested package selection, conflict handling, and symlink safety are covered by smoke checks.
- Styles use the `.tiptap-editor-*` namespace and local `--tiptap-editor-*` CSS variables.
- Icons are local React components exported through `templates/tiptap-editor/icons/index.ts`.
- Labels support `ko` and `en` with runtime locale switching and partial overrides.
- The editor supports tables, images, links, callouts, code languages, Mermaid previews, themes, density scaling, and read-only modes.
- Markdown can be loaded from a string or pasted. Document files can be dropped to insert content. The optional document toolbar opens and saves Markdown, Tiptap JSON, and HTML, with local file actions or consumer callbacks for saving.
- Inline and block formulas render with KaTeX. The toolbar opens the formula editor directly, with a live preview.
- The toolbar is a single horizontally scrollable row at all widths. On narrow screens, editor popups and dialogs adapt without changing the toolbar layout.
- Image uploads run in order and show file-level progress, cancellation, and errors. The link controls can open a URL in a new tab on desktop and mobile.
- Toolbar-created code blocks keep their language menu inside the editor root, including readable hover styles in the light theme.

### In Progress

- No feature implementation is currently in progress.

### Needs Confirmation

- Browser smoke can capture desktop and mobile screenshots. The README sample image is not a regression baseline; versioned baselines are not stored in this repository.

## Recent Changes

- Switching `documentKey` uses the new content as the saved baseline. Hiding the file controls preserves the draft and filename. Entering view-only mode cancels a pending file open (`430d0a9`, `73d13e0`, `23f3160`).
- The toolbar stays visible while scrolling. With a fixed editor height, only the document scrolls, and its scrollbar matches the toolbar in both themes (`fa9caed`, `74f721c`).
- [Browser regression tests](../scripts/fixtures/document-regressions.mjs) cover caret visibility when moving across paragraphs, extending a selection, or merging paragraphs in both auto-height and fixed-height editors (`cb13130`). They also check that short block formulas fit vertically and wide formulas scroll horizontally (`277a05a`).

## Known Issues / Watch List

- Issue: browser smoke installs Chromium into the default shared Playwright cache.
  - Risk: concurrent Playwright sessions can contend over the cache lock.
  - Workaround: run browser smoke with an isolated `PLAYWRIGHT_BROWSERS_PATH` when the shared cache is busy.
- Issue: copied consumer source is not updated automatically.
  - Risk: template changes do not propagate to existing consumers.
  - Workaround: re-copy with an intentional diff or port changes manually.

## Quick Reference

### Key Files

- `bin/tiptap-editor.js`
- `templates/tiptap-editor/TiptapEditor.tsx`
- `templates/tiptap-editor/TiptapEditor.css`
- `templates/tiptap-editor/components/`
- `templates/tiptap-editor/extensions/`
- `templates/tiptap-editor/icons/`
- `templates/tiptap-editor/dependencies.json`
- `scripts/check-template.mjs`
- `scripts/smoke-copy.mjs`
- `scripts/smoke-vite.mjs`

### Commands

- Use the [README verification commands](../README.md#local-verification) and the [maintenance guide](readme/README.en.md#maintenance) for screenshot capture.
- `pnpm smoke:vite` and `pnpm test` delete and recreate `.tmp/smoke-vite`. If a demo uses that directory, run the checks in a separate copy.
- Use the [installation guide](readme/README.en.md#installation-options) for a local checkout or a consumer monorepo.

## Validation

### Checks Run

- 2026-12-10, `74f721c`: `pnpm check` passed (96 copied source files, 28 external imports, 27 dependencies). The scrollbar change was checked in Chromium with a 300 px editor in light and dark themes.
- 2026-12-10, `cb13130`: `pnpm test` passed in a copied consumer test setup, including the Vite production build and Chromium editing tests. This was the last full run before the scrollbar-only change.
- 2026-12-07, code at `935c221`: ran `pnpm test` in an isolated copy, with screenshot capture enabled.
- 2026-12-04, recorded in `bccb5ec`: `pnpm test` and a GitHub SSH installation into a temporary consumer passed. The SSH installation was not rerun during the documentation review.

### Results

- At `935c221`, `pnpm check` validated 90 copied source files, 27 external imports, and 26 dependencies. That run captured desktop and 320 px screenshots; the temporary artifacts were not kept as baselines.

## Next Actions

1. Continue template maintenance with the next requested change. For UI changes, capture desktop and mobile screenshots at fixed viewports and compare the affected screens.
2. Treat adoption as separate work. When explicitly requested, verify the target app's build, document persistence, and image storage in that app.

## Resume Checklist

- Run `git status --short --branch --untracked-files=all` and `git log -1 --oneline`.
- Run the smallest relevant smoke check before changing editor behavior.
- Verify generated source in a fresh consumer project when changing dependency or copy behavior.
- Review desktop and mobile screenshots when changing styles or toolbar layout.

## Resume Prompt

Continue `tiptap-editor` from `docs/HANDOFF.md` and verify the current checkout. Preserve the settled boundaries: source-copy CLI, local icons, scoped native CSS, dependency edits limited to the target `package.json`, and consumer-owned generated files. Work on the requested template task and use the checks that match its scope. Do not start adoption in another repository unless requested.
