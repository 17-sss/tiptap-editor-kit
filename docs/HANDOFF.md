# HANDOFF

## Metadata

- Project: tiptap-editor
- Project ID: tiptap-editor
- Repo Root: .
- Branch: main
- Last Updated: 2026-07-29T14:32:41+09:00
- Updated By: Codex

## TL;DR

- `tiptap-editor` is a private source-copy CLI/template for installing an editable React + Tiptap editor into another project.
- Generated code is standalone and consumer-owned, with local icons, scoped native CSS, local labels, and explicit runtime dependencies.
- The primary implementation is complete; remaining work is distribution testing, persistent visual regression coverage, and test-runner reliability.

## Current Objective

- Keep the generated editor portable, predictable, and easy to modify inside consumer projects.
- Validate installation from a separate private consumer repository and preserve repeatable browser coverage for editor interactions.

## Current State

### Done

- `tiptap-editor add` copies `templates/tiptap-editor` into a consumer project.
- The CLI adds missing dependencies to the closest applicable `package.json` without running an install command.
- Dry-run, overwrite, nested package selection, conflict handling, and symlink safety are covered by smoke checks.
- Styles use the `.tiptap-editor-*` namespace and local `--tiptap-editor-*` CSS variables.
- Icons are local React components exported through `templates/tiptap-editor/icons/index.ts`.
- Labels support `ko` and `en` with runtime locale switching and partial overrides.
- The editor supports tables, images, links, callouts, Markdown paste, code languages, Mermaid previews, themes, density scaling, and readonly modes.
- Toolbar-created code blocks keep their language menu inside the editor root, including readable hover styles in the light theme.

### In Progress

- No feature implementation is currently in progress.

### Needs Confirmation

- Installation through private Git SSH has not been verified from a separate consumer repository.
- Versioned visual regression screenshots and diff artifacts are not stored in this repository.

## Recent Changes

- Change: editor namespace consistency
  - Files: template source, CSS, smoke selectors, CLI output, and documentation.
  - Details: editor classes and CSS variables consistently use the `tiptap-editor` namespace.
- Change: code block language menu behavior
  - Files: `templates/tiptap-editor/components/CodeBlockNodeView.tsx`, `templates/tiptap-editor/TiptapEditor.css`, `scripts/smoke-vite.mjs`.
  - Details: toolbar-created code blocks resolve the menu portal from the editor root, and language items use dedicated hover and selected colors.
- Change: CLI and package naming consistency
  - Files: `package.json`, `bin/tiptap-editor.js`, smoke scripts, README, and handoff.
  - Details: package, binary, examples, and help output consistently use `tiptap-editor`.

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
- Private Git usage: `npx --package git+ssh://git@github.com:<owner>/tiptap-editor.git tiptap-editor add`

## Validation

### Checks Run

- Searched the current tree, commit messages, historical paths, and every `main` tree for source-specific names and comparison-oriented terminology.
- Ran `pnpm test` with an isolated Playwright browser cache.
- Ran `node bin/tiptap-editor.js --help`.
- Ran the strict handoff validator.

### Results

- Current and historical searches returned no matches.
- Template checks validated 75 copied source files, 23 external imports, and 22 dependencies.
- Copy and Vite browser smoke tests passed.
- CLI help and strict handoff validation passed.

## Next Actions

1. Test private Git SSH installation from a separate consumer repository.
2. Add persistent visual regression screenshots and diff artifacts.
3. Consider isolating the Playwright browser cache inside `scripts/smoke-vite.mjs` for deterministic concurrent runs.

## Resume Checklist

- Run `git status --short --branch --untracked-files=all` and `git log -1 --oneline`.
- Run the smallest relevant smoke check before changing editor behavior.
- Verify generated source in a fresh consumer project when changing dependency or copy behavior.
- Review desktop and mobile screenshots when changing styles or toolbar layout.

## Resume Prompt

Continue `tiptap-editor` from `docs/HANDOFF.md`. Preserve the settled boundaries: source-copy CLI, local icons, scoped native CSS, package-json-only dependency mutation, and consumer-owned generated files. Start with the first unfinished item in `Next Actions` and run the smallest relevant check before editing.
