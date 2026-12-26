# Tiptap Editor Kit

**English** ([full guide](docs/readme/README.en.md)) | [한국어](docs/readme/README.ko.md)

A batteries-included React + Tiptap editor template you copy into your project and maintain as your own source, following shadcn/ui's source-ownership model. Instead of assembling extensions, toolbar state, Markdown/HTML/JSON persistence, image uploads, and scoped styles from scratch, copy the template once and modify it freely.

The CLI adds missing runtime dependencies to the target `package.json` and prints the install command and directory. It does not install packages or overwrite your customized files without `--overwrite`.

[Quick start](#quick-start) | [Adopt with an AI agent](#adopt-with-an-ai-agent) | [What you get](#what-you-get) | [Integration guides](#integration-guides) | [Local verification](#local-verification) | [License](#license)

## Quick start

**Requirements:** React (tested with React 19), a bundler that supports CSS imports (such as Vite, Next.js, or Webpack), Node.js 20+ for the CLI, and Node.js 22.12+ to install and build the generated editor with Mermaid 12.

**1. Copy the editor into your React app.** Run this in the target project (use `--dry-run` first to preview file and `package.json` changes, or append `#<tag>` to pin a release tag published with `tiptap-editor-kit`; tags up to `0.3.0` use the legacy `tiptap-editor` command name):

```sh
npx --package git+https://github.com/17-sss/tiptap-editor-kit.git tiptap-editor-kit add
```

**2. Install dependencies.** Run the package manager command in the directory printed by the CLI.

**3. Render the editor.** This example imports the default destination from `src/`. In Next.js App Router, place this inside a `'use client'` component:

```tsx
import {useState} from 'react';
import {TiptapEditor} from './components/TiptapEditor';
import './components/TiptapEditor/TiptapEditor.css';

export function Example() {
  const [content, setContent] = useState('<p>Hello</p>');

  return (
    <TiptapEditor
      content={content}
      onChange={({html}) => setContent(html)}
    />
  );
}
```

## Adopt with an AI agent

Paste this prompt into your coding agent (such as Claude Code, Codex, or Cursor) inside the target React repository:

```text
Add Tiptap Editor Kit from https://github.com/17-sss/tiptap-editor-kit to this project:
1. Run `npx --package git+https://github.com/17-sss/tiptap-editor-kit.git tiptap-editor-kit add --dry-run` first (pass `--path` if this is a monorepo or uses a custom components directory).
2. Run the actual `add` command, then install dependencies in the directory printed by the CLI.
3. Import `TiptapEditor` and `TiptapEditor.css` where requested (wrap with `'use client'` if this is Next.js App Router, and verify `<!doctype html>` on the host page for KaTeX standards mode).
4. Run the project's typecheck and build to verify the integration.
```

See [AI coding agent prompts](docs/readme/README.en.md#adopt-with-an-ai-coding-agent) ([한국어](docs/readme/README.ko.md#ai-에이전트로-도입하기)) for customization prompts covering themes, image upload APIs, and trimming code languages for smaller bundles.

## What you get

![Tiptap Editor showing the document toolbar, a table, highlighted Python code, a callout, and rendered equations](docs/readme/editor-preview.png)

The preview shows the light theme with `documentToolbar` and compact `density` enabled.

| Area | Included |
| --- | --- |
| Editing | Formatting, lists, tables, links, images, code blocks, callouts, and collapsible `<details>` blocks |
| Documents | Import Markdown from strings, the clipboard, or files. Open and save Markdown, Tiptap JSON, and HTML with the optional document toolbar, or convert programmatically via `importMarkdown`, `markdownToDocument`, and `jsonToMarkdown`. |
| Rich content | Full `lowlight` syntax highlighting, customizable light/dark Mermaid diagrams, and editable KaTeX formulas |
| Presentation | Light, dark, and named themes, Korean and English labels, scoped `.tiptap-editor-root` CSS, and read-only modes |

The heading menu shows the current level and supports H1 through H6. When the toolbar overflows its container, use the left and right buttons or scroll horizontally. Moving the toolbar keeps the text selected.

## Integration guides

| Topic | English | 한국어 |
| --- | --- | --- |
| Local checkout, CLI options, version pinning, and monorepos | [Installation options](docs/readme/README.en.md#installation-options) | [설치 옵션](docs/readme/README.ko.md#설치-옵션) |
| Copy-paste prompts for AI coding agents | [Adopt with an AI coding agent](docs/readme/README.en.md#adopt-with-an-ai-coding-agent) | [AI 에이전트로 도입하기](docs/readme/README.ko.md#ai-에이전트로-도입하기) |
| Markdown, files, save handlers, conversion APIs, and formulas | [Documents and Markdown](docs/readme/README.en.md#documents-and-markdown) | [문서와 마크다운](docs/readme/README.ko.md#문서와-마크다운) |
| CSS isolation, code languages, Mermaid themes, and display settings | [Editor configuration](docs/readme/README.en.md#editor-configuration) | [에디터 설정](docs/readme/README.ko.md#에디터-설정) |
| Copied file map, customization guide, and dependencies | [Generated source and dependencies](docs/readme/README.en.md#generated-source-and-dependencies) | [생성 소스와 의존성](docs/readme/README.ko.md#생성-소스와-의존성) |

## Local verification

From this repository, use the checks that cover your change:

| Command | What it checks |
| --- | --- |
| `pnpm test:release` | [Release policy](docs/release-management.md), version commits, tags, and recovery in temporary repositories |
| `pnpm check` | CLI syntax, template imports, and dependency metadata |
| `pnpm smoke:copy` | Copying files, manifest updates, monorepo selection, and overwrite safety |
| `pnpm smoke:vite` | Installation, production build, and browser interactions in a generated React app |
| `pnpm test` | All of the above. Run before merging. |

The Vite smoke test recreates `.tmp/smoke-vite`. The interactive demo uses a separate directory, `.tmp/demo-vite`. See the [maintenance guide](docs/readme/README.en.md#maintenance), [AGENTS.md](AGENTS.md), and [docs/HANDOFF.md](docs/HANDOFF.md) for repository workflow and roadmap notes.

To try the editor, run `pnpm install` and then `pnpm dev`. Open the URL printed by Vite and select **Load full sample** to see the document features and all code languages in one place. Run `pnpm dev:test` to run the full test suite before starting the demo.

## License

[MIT](LICENSE). Bundled SVG icon notices (Lucide and Radix Icons) are copied into your project as `LICENSE` inside the generated editor folder, and both those notices and consumer runtime dependency notes are documented in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
