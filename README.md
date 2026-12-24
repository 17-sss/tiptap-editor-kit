# Tiptap Editor

**English** ([full guide](docs/readme/README.en.md)) | [한국어](docs/readme/README.ko.md)

A React + Tiptap editor you copy into your project and maintain as your own source. The CLI adds missing dependencies to the target `package.json` and tells you where to install them. It does not install dependencies or update the copied code for you.

This repository is a single package containing the CLI and the source template. It can copy the editor into a standalone React app or into an app inside a consumer monorepo.

[Quick start](#quick-start) | [What you get](#what-you-get) | [Integration guides](#integration-guides) | [Local verification](#local-verification)

## Quick start

**Requirements:** a React project and access to the private Git repository. The CLI runs on Node.js 20+. Use Node.js 22.12+ to install and build the generated editor with Mermaid 12.

**1. Copy the editor.** Run this in the consumer project and replace `OWNER` with the GitHub user or organization that owns the repository:

```sh
npx --package git+ssh://git@github.com/OWNER/tiptap-editor.git tiptap-editor add
```

**2. Install dependencies.** Run the install command in the directory printed by the CLI.

**3. Render the editor.** This example assumes the component importing it is in `src/`:

```tsx
import {TiptapEditor} from './components/TiptapEditor';
import './components/TiptapEditor/TiptapEditor.css';

export function Example() {
  return <TiptapEditor content="<p>Hello</p>" />;
}
```

## What you get

![Tiptap Editor showing the document toolbar, a table, highlighted Python code, a callout, and rendered equations](docs/readme/editor-preview.png)

The preview shows the light theme with `documentToolbar`, compact `density`, and `experimentalStyle` enabled.

| Area | Included |
| --- | --- |
| Editing | Formatting, lists, tables, links, images, code blocks, callouts, and collapsible `<details>` blocks |
| Documents | Import Markdown from strings, the clipboard, or files. Open and save Markdown, Tiptap JSON, and HTML with the optional document toolbar, or convert programmatically via `importMarkdown`, `markdownToDocument`, and `jsonToMarkdown`. |
| Rich content | Full `lowlight` syntax highlighting, customizable Mermaid diagrams, and editable KaTeX formulas |
| Presentation | Light and dark themes, Korean and English labels, scoped CSS, and read-only modes |

The heading menu shows the current level and supports H1 through H6. When the toolbar overflows its container, use the left and right buttons or scroll horizontally. Moving the toolbar keeps the text selected.

## Integration guides

| Topic | English | 한국어 |
| --- | --- | --- |
| Local checkout, CLI options, and consumer monorepos | [Installation options](docs/readme/README.en.md#installation-options) | [설치 옵션](docs/readme/README.ko.md#설치-옵션) |
| Markdown, files, save handlers, and formulas | [Documents and Markdown](docs/readme/README.en.md#documents-and-markdown) | [문서와 마크다운](docs/readme/README.ko.md#문서와-마크다운) |
| CSS isolation, languages, and display settings | [Editor configuration](docs/readme/README.en.md#editor-configuration) | [에디터 설정](docs/readme/README.ko.md#에디터-설정) |
| Source ownership and dependency compatibility | [Generated source and dependencies](docs/readme/README.en.md#generated-source-and-dependencies) | [생성 소스와 의존성](docs/readme/README.ko.md#생성-소스와-의존성) |

## Local verification

From this repository, use the checks that cover your change:

| Command | What it checks |
| --- | --- |
| `pnpm test:release` | [Release policy](docs/release-management.md), version commits, tags, and recovery in temporary repositories |
| `pnpm check` | CLI syntax, template imports, and dependency metadata |
| `pnpm smoke:copy` | Copying files, manifest updates, monorepo selection, and overwrite safety |
| `pnpm smoke:vite` | Installation, production build, and browser interactions in a generated React app |
| `pnpm test` | All of the above. Run before merging. |

The Vite smoke test recreates `.tmp/smoke-vite`. The interactive demo uses a separate directory, `.tmp/demo-vite`. See the [maintenance guide](docs/readme/README.en.md#maintenance) for visual checks and [AGENTS.md](AGENTS.md) for repository rules.

To try the editor, run `pnpm install` and then `pnpm dev`. Open the URL printed by Vite and select **Load full sample** to see the document features and all code languages in one place. Run `pnpm dev:test` to run the full test suite before starting the demo.
