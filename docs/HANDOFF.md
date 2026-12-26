# HANDOFF

## Metadata

- Project: tiptap-editor-kit
- Project ID: tiptap-editor-kit
- Repo Root: .
- Branch: chore/prepare-public-release
- Last Updated: 2026-12-26
- Updated By: Antigravity

## TL;DR

- `tiptap-editor-kit` (`17-sss/tiptap-editor-kit`) is a single-package, batteries-included source-copy CLI and React + Tiptap editor template following shadcn/ui's source-ownership model.
- Release `0.3.0` (`0f0634d`) shipped collapsible `<details>`/`<summary>` blocks, full `lowlight` language highlighting, programmatic document conversion APIs (`importMarkdown`, `markdownToDocument`, `jsonToMarkdown`), and per-theme Mermaid customization.
- `chore/prepare-public-release` prepares the repository for public release: package/CLI rename to `tiptap-editor-kit` (keeping `tiptap-editor` as a CLI alias), MIT `LICENSE`, public HTTPS installation docs, copied file map, AI agent prompts, and this refreshed architectural handoff.

## Current Objective

- Complete public-release preparation on `chore/prepare-public-release` (`tiptap-editor-kit` naming, MIT license, HTTPS docs, agent onboarding prompts, and GitHub About metadata) without prematurely flipping GitHub visibility to public.
- Preserve the prioritized backlog for future modularity and customization improvements so subsequent sessions can tackle them incrementally.

## Current State

### Done

- `tiptap-editor-kit add` (alias `tiptap-editor add` and compatibility shim `bin/tiptap-editor.js`) copies 112 files from `templates/tiptap-editor` (including `LICENSE` with bundled Lucide/Radix icon notices) into standalone or monorepo React apps and updates only the target `package.json` (27 runtime dependencies).
- Dry-run, overwrite protection, nested `package.json` selection, semver conflict checks, and symlink guards are covered by `pnpm smoke:copy`.
- Editor features in `0.3.0`: formatting, H1-H6 headings, lists, tables, links, ordered/cancellable image uploads, callouts, collapsible `<details>`/`<summary>` blocks, KaTeX inline/block formulas, full `lowlight` syntax highlighting (`shell` -> Bash + `shell-session`/`console` + raw unknown language preservation), customizable light/dark Mermaid themes (`securityLevel: 'strict'`), Markdown/JSON/HTML file open/save/drop, programmatic conversion APIs, `ko`/`en` labels, light/dark/named themes, density scaling, and `.tiptap-editor-root` CSS isolation.
- Package metadata, CLI (`bin/tiptap-editor-kit.js`), `LICENSE` (MIT), `README.md`, `docs/readme/README.en.md`, and `docs/readme/README.ko.md` are updated for public HTTPS adoption (`17-sss/tiptap-editor-kit`).

### In Progress

- Branch `chore/prepare-public-release` is verified and ready for PR review and merge. Visibility switch from private to public is owner-controlled after merge.

### Needs Confirmation

- Owner switches `17-sss/tiptap-editor-kit` visibility from private to public after this branch merges to `main`.
- WebKit / Safari manual check remains unverified on Linux due to missing system shared libraries (`libevent-2.1.so.7`, `libgstcodecparsers-1.0.so.0`, `libavif.so.13`, `libx264.so`).

## Recent Changes

- `0f0634d` (`0.3.0`, PR #3): Added collapsible blocks, full `lowlight` languages, `importMarkdown`/`markdownToDocument`/`jsonToMarkdown`, and `codeBlockOptions.mermaid.themes`, validated in Chromium (`pnpm test`) and Firefox.
- `7b481c9`: Renamed package and CLI entrypoint to `tiptap-editor-kit` (`bin/tiptap-editor-kit.js`, keeping `tiptap-editor` alias), switched CLI examples to HTTPS, and added root `LICENSE` (MIT).
- `7f74027`: Updated `README.md`, `docs/readme/README.en.md`, and `docs/readme/README.ko.md` with public HTTPS install, React/Next.js/TypeScript prerequisites, copied file map, and AI coding agent prompts.
- `b2cb3c1` & `8d517f7`: Added `THIRD_PARTY_NOTICES.md` and copied `templates/tiptap-editor/LICENSE` (MIT + Lucide/Feather + Radix Icons), restored `bin/tiptap-editor.js` shim, fixed `#<tag>` version-pinning and `constants.ts` file map, and clarified license copy notes.

## Known Issues / Watch List

- Issue: All-or-nothing copy bundles all 112 files (~12.4k LOC) and 27 runtime dependencies.
  - Risk: Consumers who do not need Mermaid 12 or full `lowlight` still inherit Node.js 22.12+ and ~874 kB minified (~276 kB gzip) bundle overhead unless they manually trim files.
  - Workaround: Documented manual file map and `lowlight.ts` trimming in READMEs; tracked as Future Action 1 below.
- Issue: Core template files are large (`TiptapEditor.css` ~2,224 LOC, `extensions/Details.ts` ~1,205 LOC, `index.hooks.ts` ~1,000 LOC, `TiptapEditor.tsx` ~840 LOC).
  - Risk: Higher friction when humans directly customize toolbar layout, extensions, or styles in copied source.
  - Workaround: Tracked as Future Action 2 below.
- Issue: Copied consumer source does not auto-update when this template evolves.
  - Risk: Bug fixes and new features require intentional re-copy or manual porting.
  - Workaround: Recommend version-pinned installs (`#<tag>`) and `--dry-run` diffs before `--overwrite`.
- Issue: Browser smoke shares the Playwright browser cache path by default.
  - Risk: Concurrent Playwright sessions can contend on cache locks.
  - Workaround: Pass an isolated `PLAYWRIGHT_BROWSERS_PATH` when needed.

## Quick Reference

### Key Files

- `bin/tiptap-editor-kit.js` (CLI entrypoint) and `bin/tiptap-editor.js` (compatibility shim)
- `LICENSE`, `THIRD_PARTY_NOTICES.md`, `templates/tiptap-editor/LICENSE`
- `templates/tiptap-editor/index.ts`, `TiptapEditor.tsx`, `index.hooks.ts`, `TiptapEditor.css`, `palette.ts`
- `templates/tiptap-editor/extensions/` (`Details.ts`, `Callout.tsx`, `EditorMath.ts`, `CodeBlockWithCopy.ts`, etc.)
- `templates/tiptap-editor/components/` (`CodeBlockNodeView.tsx`, `MermaidPreview.tsx`, `DocumentToolbar.tsx`, etc.)
- `templates/tiptap-editor/lowlight.ts`, `documentConversion.ts`, `labels.json`, `dependencies.json`
- `scripts/check-template.mjs`, `scripts/smoke-copy.mjs`, `scripts/smoke-vite.mjs`, `scripts/release.test.mjs`
- `README.md`, `docs/readme/README.en.md`, `docs/readme/README.ko.md`, `docs/release-management.md`

### Commands

- `pnpm test` — runs `test:release`, `check`, `smoke:copy`, and `smoke:vite` (recreates `.tmp/smoke-vite`).
- `pnpm dev` — runs interactive showcase demo in `.tmp/demo-vite` (separate from `.tmp/smoke-vite`).
- `TIPTAP_EDITOR_SMOKE_ARTIFACT_DIR="$PWD/.artifacts/visual-regression/tiptap-editor-kit" pnpm smoke:vite` — captures visual checks.

## Validation

### Checks Run

- 2026-12-25 (`0.3.0` / PR #3): `pnpm test` passed in Chromium; 4 extension smoke suites (`smokeCodeTheme`, `smokeDetails`, `smokeDocumentConversion`, `smokeMermaidThemes`) passed in Firefox.
- 2026-12-26 (`7b481c9`): `node bin/tiptap-editor-kit.js --help`, `pnpm check`, `pnpm smoke:copy`, and `pnpm test:release` (7/7) passed.
- 2026-12-26 (`b2cb3c1`): Full `pnpm test` (`test:release` 7/7, `check` 112 files / 27 imports / 27 dependencies, `smoke:copy`, `smoke:vite` in Chromium), `check_docs.py` (68 local targets, 0 warnings, 0 errors), and `validate_handoff.py --strict` (`Valid`) passed.

### Not Run Yet

- Fresh HTTPS `npx --package` install test against `17-sss/tiptap-editor-kit` (pending repository visibility switch to public).
- WebKit / Safari interactive verification (blocked on Linux host missing WebKit shared libraries).

## Next Actions

1. **Optional feature presets / selective copy (`--without` or feature flags)**: Design CLI support for excluding heavy optional features (such as `mermaid`, `math`, `document-toolbar`, or choosing a compact `lowlight` language pack) so consumers who do not need Mermaid 12 or full `lowlight` avoid extra Node 22.12+ and bundle costs.
2. **Modularize large template files for easier human editing**: Split `TiptapEditor.css` by feature (base/toolbar/tables/code/mermaid/details/math/uploads), split `index.hooks.ts` into extension registry + command hooks + state selectors, and decompose `TiptapEditor.tsx` toolbar sections so consumers can remove or reorder features with minimal diff.
3. **Composable toolbar/editor API (shadcn-style compound components)**: Evaluate exposing optional composable primitives (`TiptapEditorRoot`, `TiptapEditorToolbar`, `TiptapEditorContent`) underneath the batteries-included `<TiptapEditor />` wrapper so users can rearrange toolbar groups in JSX without rewriting internal state wiring.
4. **Post-public polish**: After merging and making `17-sss/tiptap-editor-kit` public, verify a fresh HTTPS `npx --package` install from `17-sss/tiptap-editor-kit` in a clean consumer app and refresh `docs/readme/editor-preview.png` if desired.

## Resume Checklist

- Run `git status --short --branch --untracked-files=all` and `git log -5 --oneline`.
- Confirm whether `17-sss/tiptap-editor-kit` is public and whether `chore/prepare-public-release` has been merged.
- Run `pnpm check` and targeted smoke checks before changing CLI or template behavior; run full `pnpm test` before opening or merging a PR.
- Keep `.tiptap-editor-root` CSS scoping, local SVG icons, and consumer-owned source boundaries intact.

## Resume Prompt

Continue `tiptap-editor-kit` from `docs/HANDOFF.md`. First verify the current branch, `git status`, and recent commits against this handoff. Preserve the settled boundaries: batteries-included source-copy CLI, consumer-owned files, local SVG icons, scoped `.tiptap-editor-root` CSS, and `package.json`-only dependency updates without auto-install. Pick the highest-priority item in `Next Actions` matching the user's request and validate with the repository checks (`pnpm check`, `pnpm smoke:copy`, `pnpm smoke:vite`, `pnpm test`).
