# HANDOFF

## Metadata

- Project: tiptap-editor
- Project ID: tiptap-editor
- Repo Root: .
- Branch: main
- Last Updated: 2026-12-04T11:09:43+09:00
- Updated By: Codex

## TL;DR

- `tiptap-editor` is a private source-copy CLI/template for installing an editable React + Tiptap editor into another project.
- Generated code is standalone and consumer-owned, with local icons, scoped native CSS, local labels, and explicit runtime dependencies.
- The editor and source-copy workflow are implemented and verified. Browser smoke can capture desktop and mobile screenshots, and versioned visual baselines are still pending.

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
- The editor supports tables, images, links, callouts, Markdown paste, code languages, Mermaid previews, themes, density scaling, and readonly modes.
- Image uploads run in order and show file-level progress, cancellation, and errors. The link controls can open a URL in a new tab on desktop and mobile.
- Toolbar-created code blocks keep their language menu inside the editor root, including readable hover styles in the light theme.

### In Progress

- No feature implementation is currently in progress.

### Needs Confirmation

- Verify content and image persistence in each project that adopts the editor.
- Versioned visual regression screenshots and diff artifacts are not stored in this repository.

## Recent Changes

- `5959f9c` adds image upload progress and cancellation, new-tab link opening, and browser regression coverage for editing, uploads, and responsive layout.
- Change: code block language menu behavior
  - Files: `templates/tiptap-editor/components/CodeBlockNodeView.tsx`, `templates/tiptap-editor/TiptapEditor.css`, `scripts/smoke-vite.mjs`.
  - Details: toolbar-created code blocks resolve the menu portal from the editor root, and language items use dedicated hover and selected colors.

## Known Issues / Watch List

- Issue: browser smoke installs Chromium into the default shared Playwright cache.
  - Risk: concurrent Playwright sessions can contend over the cache lock.
  - Workaround: run browser smoke with an isolated `PLAYWRIGHT_BROWSERS_PATH` when the shared cache is busy.
- Issue: visual regression evidence is not persisted.
  - Risk: visual changes are harder to compare across sessions.
  - Workaround: capture a fixed viewport and store versioned screenshots and diffs under `.artifacts/visual-regression/`.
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

- `pnpm check`
- `pnpm smoke:copy`
- `pnpm smoke:vite`
- `pnpm test`
- Local copy test: `node bin/tiptap-editor.js add --cwd <consumer-root> --path <destination>`
- Private Git usage: `npx --package git+ssh://git@github.com/OWNER/tiptap-editor.git tiptap-editor add`
- Optional screenshot capture: `TIPTAP_EDITOR_SMOKE_ARTIFACT_DIR="$PWD/.artifacts/visual-regression/tiptap-editor" pnpm smoke:vite`

## Validation

### Checks Run

- Ran `pnpm test`, including the Vite build and Chromium smoke tests.
- Installed from GitHub over SSH in a separate temporary consumer project and checked the copied source and dependency metadata.
- Ran the strict handoff validator.

### Results

- Template checks validated 76 copied source files, 23 external imports, and 22 dependencies.
- CLI copy, Vite build, browser smoke, and strict handoff validation passed.

## Next Actions

1. When a consumer project is selected, verify its editor build and connect its content and image persistence.
2. Add versioned desktop and mobile screenshots for repeatable visual comparisons.

## Resume Checklist

- Run `git status --short --branch --untracked-files=all` and `git log -1 --oneline`.
- Run the smallest relevant smoke check before changing editor behavior.
- Verify generated source in a fresh consumer project when changing dependency or copy behavior.
- Review desktop and mobile screenshots when changing styles or toolbar layout.

## Resume Prompt

Continue `tiptap-editor` from `docs/HANDOFF.md`. Preserve the settled boundaries: source-copy CLI, local icons, scoped native CSS, package-json-only dependency mutation, and consumer-owned generated files. Start with the first unfinished item in `Next Actions` and run the smallest relevant check before editing.
