# Tiptap Editor Kit: Integration Guide

[Project overview](../../README.md) | **English** | [한국어](README.ko.md)

This guide covers installation, editor configuration, customization, and document persistence in a React app. The CLI copies the editor template into your repository as batteries-included source. Your app owns the copied files, including any later changes.

- [Quick start](#quick-start)
- [Adopt with an AI coding agent](#adopt-with-an-ai-coding-agent)
- [Installation options](#installation-options)
- [Documents and Markdown](#documents-and-markdown)
- [Editor configuration](#editor-configuration)
- [Generated source and dependencies](#generated-source-and-dependencies)
- [Maintenance](#maintenance)
- [License](#license)

## Quick start

**Prerequisites**

- React (tested with React 19) and a bundler that supports CSS imports (Vite, Next.js, Webpack, etc.)
- Node.js 20+ for the CLI, and Node.js 22.12+ to install and build the generated editor with Mermaid 12
- A host document with `<!doctype html>` so KaTeX renders in standards mode (TypeScript typing for `labels.json` is already covered by the copied `json.d.ts`)

From your React app, run:

```sh
npx --package git+https://github.com/17-sss/tiptap-editor-kit.git tiptap-editor-kit add
```

To pin a specific release tag published with `tiptap-editor-kit`, append `#<tag>` (for example, `#0.4.0` once released; tags up to `0.3.0` predate the rename and use `tiptap-editor` as the command name):

```sh
npx --package git+https://github.com/17-sss/tiptap-editor-kit.git#<tag> tiptap-editor-kit add
```

Run the install command in the directory reported by the CLI. The following example imports the default destination from a file in `src/`. In Next.js App Router, add `'use client'` at the top of the file rendering `TiptapEditor`:

```tsx
import {useState} from 'react';
import {TiptapEditor} from './components/TiptapEditor';
import './components/TiptapEditor/TiptapEditor.css';

export function Example() {
  const [content, setContent] = useState('<p>Hello</p>');

  return (
    <TiptapEditor
      locale="en"
      content={content}
      onChange={({html}) => setContent(html)}
    />
  );
}
```

> `EditorMath.ts` imports `katex/dist/katex.min.css` automatically for regular DOM rendering. Load `katex/dist/katex.min.css` manually only when rendering inside a Shadow DOM.

## Adopt with an AI coding agent

If you use a coding agent (such as Claude Code, Codex, or Cursor), you can copy one of the prompts below directly into your target React repository.

### Initial setup prompt

```text
Integrate Tiptap Editor Kit (https://github.com/17-sss/tiptap-editor-kit) into this project:
1. Inspect the repository layout (standalone app vs monorepo) and run:
   npx --package git+https://github.com/17-sss/tiptap-editor-kit.git tiptap-editor-kit add --dry-run
   (pass `--path` and `--package-json` if needed).
2. Confirm there are no conflicting dependencies, then run the `add` command and install dependencies in the directory printed by the CLI.
3. Render `TiptapEditor` with `TiptapEditor.css` imported in the requested screen. If this is Next.js App Router, wrap it in a `'use client'` component, and check `<!doctype html>` on the host page.
4. Run the project's typecheck and production build to confirm everything succeeds.
```

### Customization prompt

```text
Customize the copied TiptapEditor under src/components/TiptapEditor to match this app:
1. Connect our app's light/dark theme state via `themeOptions` and configure matching `codeBlockOptions.mermaid.themes` palettes.
2. Wire our existing image upload endpoint to `onImageUpload` (propagating `AbortSignal` and progress) and enable `documentToolbar` alongside `onSave` for document saving (since `documentToolbar` defaults to `false`).
3. If bundle size matters, trim `src/components/TiptapEditor/lowlight.ts` to only the languages our app uses.
4. Keep `.tiptap-editor-root` CSS scoping intact and verify with typecheck and build.
```

## Installation options

To run the CLI from a local checkout of this repository:

```sh
pnpm install
node ./bin/tiptap-editor-kit.js add \
  --cwd ../consumer-app \
  --path src/components/TiptapEditor
```

| Option | Effect |
| --- | --- |
| `--cwd <path>` | Set the target project root. Defaults to the current directory. |
| `--path <path>` | Set the destination relative to `--cwd`. Defaults to `src/components/TiptapEditor`. |
| `--package-json <path>` | Choose the manifest to update, relative to `--cwd`. |
| `--dry-run` | Preview file and manifest changes without writing them. |
| `--overwrite` | Replace existing template files. Review the diff before replacing customized code. |

For backward compatibility with older scripts, both the `tiptap-editor` CLI alias and `node ./bin/tiptap-editor.js` forward to `tiptap-editor-kit`.

### Install into a consumer monorepo

This template repository is a single package. Use this example only when the React app receiving the editor is part of a monorepo. Run it from the consumer monorepo root. If `apps/admin/package.json` exists, the CLI updates it rather than the workspace root manifest:

```sh
npx --package git+https://github.com/17-sss/tiptap-editor-kit.git tiptap-editor-kit add \
  --cwd . \
  --path apps/admin/src/components/TiptapEditor
```

The CLI walks upward from the destination to `--cwd` and uses the closest `package.json`. Append `--package-json apps/admin/package.json` to choose it explicitly. The CLI also prints the directory and command for installing dependencies. Package manager detection checks parent directories up to the Git root and recognizes `pnpm-workspace.yaml` even before the first lockfile exists.

## Documents and Markdown

### Choose how to load content

| Source | Behavior |
| --- | --- |
| `content` prop | Accepts HTML strings or Tiptap JSON. Use `contentType="markdown"` for Markdown strings. |
| Clipboard | Plain-text Markdown is parsed when recognized. Rich HTML takes priority; a paste inside a code block stays literal. |
| File dropped into the editor | Inserts UTF-8 Markdown, Tiptap JSON, or HTML near the drop point, or at the current selection if no drop position is found. The limit is 32 MiB per drop across all supported files. Relative links and images are not rewritten. |
| **Open** in the document toolbar | Replaces the document, clears undo history, and confirms before discarding unsaved changes. Supports UTF-8 Markdown, Tiptap JSON, and HTML up to 64 MiB. |

Open and drop accept `.md`, `.markdown`, `.json`, `.html`, and `.htm`. Moving the selection or focusing another field while a dropped file loads preserves the new selection or focus. Editing the document during the read cancels the insertion. You can undo a drop separately from typing.

Markdown supports common CommonMark syntax plus tables, task lists, bare links, and `~~strikethrough~~`. Callouts (`:::callout`), collapsible blocks (`<details>` / `<summary>`), body math, and Mermaid previews are editor extensions. HTML imports are sanitized and only elements and attributes supported by the editor are retained.

Imported heading IDs survive Markdown, JSON and HTML export. Links such as `[Contents](#contents)` scroll to the matching heading in the current editor. When an ID conflicts with a browser property such as `title` or starts with `tiptap-heading-`, the editor prefixes the rendered ID with `tiptap-heading-`. Export updates only links to matching document headings. Reopening the file restores the original ID and link.

```tsx
<TiptapEditor contentType="markdown" content={'# Notes\n\n**Draft**'} />
```

When the same internal editor is reused for different records, pass a stable `documentKey` such as the record ID. Switching keys clears history and cancels pending image uploads. If you provide an external `editor` instance, manage its document lifecycle separately.

Echoing the current HTML, JSON or `editor.getMarkdown()` back as `content` preserves the selection, history and uploads. Use `contentType="markdown"` for Markdown strings. JSON key order and omitted defaults such as `textAlign: null` can vary as long as the editor schema reads the same document.

New edits survive delayed `content` updates from the pending save and the two most recent saves. Discard older responses in the app. To discard the draft and restore a specific revision, change `documentKey` along with `content`.

If the editor cannot read a JSON or Markdown update for the same document, it shows an error and keeps the current draft. If the initial load fails or a new `documentKey` fails to load, the editor clears the previous content and disables editing and saving. Pass valid `content` or open a file with the document toolbar to resume editing.

### Save locally or in your app

Enable `documentToolbar` to show **Open**, **Save**, and **Save as** after undo and redo.

By default, the editor embeds selected images as data URLs and saves files on the device. To use a server, handle authentication and requests in your app and pass the callbacks you need via `onImageUpload`, `onSave` or `onSaveAs`. The browser still loads remote images referenced by URL in the document.

```tsx
<TiptapEditor
  documentToolbar
  documentKey={note.id}
  documentName={note.name}
  onSave={(file) => saveNote(note.id, file.json)}
  onSaveAs={(file) => createNote(file.fileName, file.json)}
/>
```

- `onSave` and `onSaveAs` override their corresponding local actions independently. Each receives `{fileName, format, markdown, html, json}` for the same document revision. Return a promise for asynchronous saves. A rejected save leaves the document marked as unsaved.
- The `editor` in `onChange` is live. Each of `html` and `json` is computed once, on first access, from the document at the time of the change. For long documents, read only the fields you need. For example, `onChange={({json}) => setDraft(json)}` skips HTML serialization.
- When a document ends with a block such as an image or table, the editor adds an empty paragraph for typing. Built-in saves and the document data in `onChange`, `onSave` and `onSaveAs` omit this temporary paragraph and keep blank paragraphs written by the author. The live `editor.getJSON()` and `editor.getHTML()` methods may include the typing paragraph.
- An external `editor` without the Markdown extension supports HTML and JSON file actions. Its save callbacks receive `markdown: null`.
- If the final file exceeds 64 MiB including embedded images and formatting, the built-in save skips the write or download and keeps any changes marked as unsaved. Custom save callbacks set their own limits.
- Without a handler, the first **Save** and each **Save as** ask for a name and format, then open the browser's destination picker when available. If the picker is unavailable or blocked, the editor asks the user to download a copy explicitly. Later saves can reuse a chosen destination. Opening a file does not grant write access to it.
- HTML files and the `html` field in save callbacks include document styles and static MathML. They open without the editor or a CDN. External images still load from their original URLs. Passing the complete saved HTML back as `content` preserves repeated spaces and code indentation. The `html` field in `onChange` contains only the body fragment.
- The page background stays transparent. Dark-theme exports use dark body text for readability on light paper. Tables and quotes keep the theme colors at save time. If an explicit text color blends into its surroundings, the export adds a light or dark backing behind just that text. It adjusts text colors for contrast on custom callout backgrounds and highlights. Reopening keeps the original colors.
- Code blocks retain syntax highlighting. HTML embeds a Mermaid preview as an SVG image when it matches the source at save time. If rendering is pending or failed, the file shows the source. Reopen the file in the editor to edit the diagram as code.

Markdown export uses standard syntax for ordinary paragraphs and simple tables. It preserves subscripts, superscripts, styled spaces, consecutive empty paragraphs, blank paragraphs within lists or callouts, conflicting inline code delimiters, resized images and aligned blocks using HTML. The same applies to nested code blocks with tabs or whitespace-only lines, and to tables with no header row, explicit column widths, mixed alignments within a column, merged cells, lists or multiple paragraphs in a cell. These formats survive reopening in this editor. If another viewer strips HTML, keep a Tiptap JSON copy of the original.

When offering a format choice, your app can inspect the document JSON. This example suggests JSON only for alignment, column widths or merged cells. Keep Markdown available as a download.

```ts
import type {JSONContent} from '@tiptap/react';

function suggestJson({attrs, content}: JSONContent): boolean {
  if (attrs?.textAlign || attrs?.colwidth || attrs?.colspan > 1 || attrs?.rowspan > 1) return true;
  return content?.some(suggestJson) ?? false;
}
```

Save and Save as are blocked while images are pending or failed. Retry or exclude failed files to continue. Each save request starts a new undo group. Changes made while the response is pending remain unsaved.

With `documentToolbar` enabled, Ctrl/Cmd+S saves while the editor is focused. Adding Shift invokes Save as and takes precedence over strikethrough. The built-in shortcuts ignore saves during IME composition. Commit the text first. Set `saveShortcut={false}` if your app handles shortcuts. With or without the toolbar, `onImageUploadStateChange` reports queued and in-flight uploads together as `pending`, plus `failed`. Apply the same guard to your own buttons and shortcuts.

```tsx
const [uploads, setUploads] = useState({pending: 0, failed: 0});
const saveBlocked = uploads.pending > 0 || uploads.failed > 0;

return (
  <>
    <TiptapEditor onImageUpload={upload} onImageUploadStateChange={setUploads} />
    <button disabled={saveBlocked} onClick={saveDraft}>Save</button>
  </>
);
```

For an app-managed save, use the internal `editor` from `onChange`. Check `editor.view.composing` and `saveBlocked` first. Call `editor.commands.closeHistoryGroup()` once when taking the snapshot, before awaiting the response. Undo can then return to the saved version even if typing resumes immediately. External editor instances may have different commands depending on their extensions.

### Programmatic document conversion APIs

The copied entry point exports three helpers that reuse the editor's built-in schema and Markdown extensions:

```ts
import {
  importMarkdown,
  jsonToMarkdown,
  markdownToDocument,
} from './components/TiptapEditor';

const doc = markdownToDocument('# Notes\n\n<details open>\n<summary>**Summary**</summary>\n\nBody\n\n</details>');
const markdown = jsonToMarkdown(doc.toJSON());

// Replace an existing editor's content as a single undoable step.
importMarkdown(editor, markdown);
```

| Function | Input | Return value | Error behavior | DOM requirement |
| --- | --- | --- | --- | --- |
| `markdownToDocument(source)` | Markdown `string` | Validated ProseMirror document `Node` (`doc`) | Throws `TypeError` for non-strings and throws on schema or parser failures. Always destroys its temporary headless `Editor`. | No mounted UI required, but requires browser DOM globals (`document`, `window`). Throws in DOM-less Node.js runtimes. |
| `jsonToMarkdown(source)` | Tiptap JSON `string` or `JSONContent` object | Markdown `string` | Throws `TypeError` for invalid input types and throws on invalid JSON, schema errors, or if the generated Markdown fails schema re-parsing and validation (`Node.check()`). Always destroys its temporary headless `Editor`. | No mounted UI required, but requires browser DOM globals (`document`, `window`). Throws in DOM-less Node.js runtimes. |
| `importMarkdown(editor, source)` | Live `Editor` instance and Markdown `string` | `void` | Throws if `editor` is destroyed, Markdown is disabled, `source` is not a string, or parsing fails. On failure, leaves the current document, undo history, and active image uploads untouched. | Uses the provided `Editor` instance (with its DOM environment). |

`importMarkdown(editor, source)` replaces the document in a single undoable history step while keeping earlier edits in the undo stack. It cancels in-flight image uploads via transaction metadata so late completions cannot insert images into the replaced document.

### Formulas, collapsible blocks, and diagrams

Use the **Collapsible block** toolbar button to insert or unwrap `<details>` blocks with editable `<summary>` headings. While editing, collapsible blocks stay expanded so body content stays reachable by pointer and keyboard, while the block header lets authors toggle the stored `open` attribute (**Open by default** / **Collapsed by default**) or unwrap the block. Read-only modes and exported standalone HTML preserve the stored `open` state and native toggle interaction without JavaScript. JSON, HTML, and Markdown exports preserve summary formatting, nested blocks, and `open`.

Markdown import supports inline math (`$...$` and `\(...\)`) and standalone blocks (`$$...$$` and `\[...\]`). Inline code and fenced code remain literal. Select **Insert formula** in the toolbar to add a formula. Click an existing formula, or select it and press `Enter`, to edit it with a KaTeX preview.

Serve the host page with `<!doctype html>` so KaTeX renders in standards mode. For formulas, the `html` field passed to `onChange` contains `data-latex`. The HTML generated by the file save actions also includes rendered MathML. Select Mermaid as the language of a code block to preview a diagram.

## Editor configuration

By default the editor grows with its content and the toolbar sticks to the top while the editor is in view. To scroll only the document, set `style={{height: '400px'}}` or `style={{height: '100dvh'}}` on `TiptapEditor`. This works with or without `documentToolbar`.

The heading menu shows the current level and supports H1 through H6. An external editor can restrict the available levels. When the toolbar overflows, scroll horizontally or use the left and right buttons to reach hidden tools while keeping the text selected.

With `viewOnly` or `editable={false}`, press Tab to focus a table that overflows its container and use the left and right arrow keys to scroll. While editing, Tab moves to the next cell.

Select part of a paragraph or heading to turn just that text into a callout, blockquote or code block. The surrounding text keeps its formatting. Undo once to restore the original selection and formatting. Selections across separate list items or table cells are left intact.

Code blocks preserve text and line breaks. Conversion skips ranges that contain inline images or formulas. With just a caret, the editor checks the entire paragraph. Select only the text to convert it separately.

| Need | Setting |
| --- | --- |
| Change language | Use `locale="ko"` or `locale="en"`. Use `labels` to override selected strings for the active locale. |
| Change density | Pass a number such as `density={0.9}` to scale everything, or use `{fontScale, spacingScale, componentScale}` to adjust each separately. Missing or invalid values fall back to `1`. |
| Lock editing | Use `editable={false}` to disable editing. `viewOnly` hides editing controls and the code-language picker. Readers can still switch themes, copy code, and show the Mermaid preview, source, or both. |
| Mermaid display | By default Mermaid uses `theme: 'default'`, a light preview canvas, and `securityLevel: 'strict'`. In view-only mode the menu lets readers select code, preview, or both; set `codeBlockOptions={{ mermaid: { preview: true } }}` to show the diagram and copy button without the menu. Pass `codeBlockOptions={{ mermaid: { themes: { light, dark } } }}` to customize `theme`, `themeVariables`, `fontFamily`, `flowchart`, `sequence`, or `gantt` per editor theme while keeping `securityLevel: 'strict'`. |
| Code highlighting & copy button | Explicit code fences highlight any language supported by `lowlight` (`shell` maps to Bash while `shell-session` / `console` remain available), while automatic detection stays bounded to a curated subset. The language dropdown keeps a compact common list and shows the raw language identifier for other or unknown languages without altering their source. Set `codeBlockOptions={{ typescript: { showCopyButton: false } }}` to hide the copy button for a language; missing or unrecognized languages use the `plaintext` setting. |
| Customize image uploads | Provide `onImageUpload` to integrate storage. Uploads are processed in order, support progress and cancellation, and use a base64 fallback without a handler. |

Each selection accepts up to three images by default. For example, `<TiptapEditor imageUploadLimit={10} onImageUpload={upload} />` allows ten. The editor checks the image type and 5 MiB limit per file, processes valid files in selection order, and reports rejected or excess files individually.

Open the status button at the bottom right to see progress and errors for each file. Tab moves through the actions and Escape closes the list. Canceling or excluding a file with the keyboard moves focus to the next file or, at the end of the list, to the previous file. Percentages appear only when the uploader reports transfer progress. After it reports 100%, the editor shows **Processing** until the upload resolves.

While uploads are pending or failed, the list shows only those files. The status button keeps completed files in the count. Canceling or excluding a file reduces the total. Once all remaining files succeed, a completion notice appears briefly.

Images follow their original insertion points through edits. In the same document, `viewOnly` and `editable={false}` block new uploads while queued uploads finish and failed items remain available. Unmounting cancels pending uploads and resets the reported counts. Deleting an insertion point cancels its request with an explanation. In edit mode, retry a failed upload in place or exclude the file. Signal a permanent failure with `throw Object.assign(new Error('Unsupported format'), {retryable: false})`. Pass the third argument, an `AbortSignal`, to your transport.

The Mermaid `viewOnlyMode` option was removed. Omit it for the old `interactive` behavior, or replace `preview-with-copy` with `{ preview: true }`. For the old `preview-only` behavior, hide copy only in the viewer with `{ preview: true, showCopyButton: !viewOnly }`.

#### Custom Mermaid themes

When `codeBlockOptions.mermaid.themes` is omitted, the editor keeps Mermaid's default theme on a white canvas. To match your app's light and dark palettes, pass optional per-theme Mermaid settings. Configuration and rendering are serialized internally, so multiple editors on the same page can use different Mermaid themes safely and `securityLevel: 'strict'` is always enforced.

```tsx
<TiptapEditor
  codeBlockOptions={{
    mermaid: {
      themes: {
        light: {
          theme: 'base',
          fontFamily: 'Inter, system-ui, sans-serif',
          themeVariables: {
            background: '#f8fafc',
            primaryColor: '#e8f0fe',
            primaryBorderColor: '#1a73e8',
            primaryTextColor: '#1e293b',
            lineColor: '#3498db',
          },
          flowchart: {curve: 'basis', nodeSpacing: 44},
        },
        dark: {
          theme: 'base',
          fontFamily: 'Inter, system-ui, sans-serif',
          themeVariables: {
            darkMode: true,
            background: '#1e242c',
            primaryColor: '#243447',
            primaryBorderColor: '#64b5f6',
            primaryTextColor: '#e2e8f0',
            lineColor: '#60a5fa',
          },
        },
      },
    },
  }}
/>
```

Note on bundle size: registering the full `lowlight` language pack (`all`) adds roughly 874 kB minified (~276 kB gzip) to a Vite consumer bundle compared with a 12-language subset. Because your app owns the copied source, you can trim `lowlight.ts` to only the languages you need if bundle size is critical.

`TiptapEditor.css` scopes the editor and its base ProseMirror styles under `.tiptap-editor-root`. The internal editor disables Tiptap's automatic CSS injection into `document.head`. Set `injectCSS: false` on external editor instances as well if you want to avoid global injection.

The default editor uses the regular DOM, so host styles can still affect it. If you wrap the editor in a Shadow DOM, load both `TiptapEditor.css` and `katex/dist/katex.min.css` inside that boundary.

### Theme

| Behavior | `themeOptions` |
| --- | --- |
| Hide only the toggle | `{showToggle: false}` |
| Always light or dark | `{value: 'light'}` or `{value: 'dark'}` |
| Follow the operating system | `{value: 'system'}`. Updates while the page is open. |
| Control from the host app | `{value: appTheme, onChange: setAppTheme}`. The toggle requests a change from the host. |

Fixed and system modes have no toggle. In manual mode, the initial theme comes from the saved preference, then `defaultValue`, then the system. The existing `theme`, `defaultTheme`, and `onThemeChange` props still work; corresponding `themeOptions` fields take precedence.

SSR renders the editor shell; the editing surface mounts in the browser. Without access to the OS preference or browser cookie, the server uses the dark mapping in system mode and `defaultValue` (dark if omitted) in manual mode. The browser applies its preference after hydration. To show the same colors on the server, pass an app-selected theme via `value`.

Override only the tokens you need for each light or dark palette. Overrides are scoped to the editor instance, so two editors on one page can use different palettes.

```tsx
<TiptapEditor themeOptions={{
  value: 'system',
  tokens: {
    light: {'--tiptap-content-bg': '#fffaf4', '--tiptap-fg': '#33291e'},
    dark: {'--tiptap-content-bg': '#201e24', '--tiptap-fg': '#f5edf8'},
  },
}} />
```

#### Named themes

Register a base and tokens in `themes`, then select the theme with `value: 'ocean'`. Names are local to each editor. This example keeps the built-in light theme and selects Ocean when the OS switches to dark:

```tsx
<TiptapEditor themeOptions={{
  value: 'system',
  systemThemes: {dark: 'ocean'},
  themes: {
    ocean: {base: 'dark', tokens: {
      '--tiptap-content-bg': '#10232c',
      '--tiptap-code-control-bg': '#18343e',
      '--tiptap-syntax-keyword': '#97e5dc',
    }},
  },
}} />
```

The editor applies the base palette, then `tokens[base]`, then the named theme's tokens. Scope additional CSS with `.tiptap-editor-root[data-theme-name="ocean"]`; `data-theme` remains `light` or `dark`. The host selects named themes and the editor hides its toggle. The names `light`, `dark`, and `system` are reserved. An unknown name falls back to `defaultValue` (or `light`) when selected directly, or to the OS brightness when selected through a system mapping.

## Generated source and dependencies

The [editor template](../../templates/tiptap-editor) is copied to the destination as React source. Import from its `index.ts` entry point and load `TiptapEditor.css` separately. Components, extensions, local icons, and `labels.json` live in the copied folder.

### Where to customize the copied source

Because your app owns every copied file, edit the template directly when props are not enough:

| What you want to change | Files to edit inside your copied folder |
| --- | --- |
| Public exports and types | `index.ts`, `types.ts` |
| Toolbar layout, button order, or adding/removing controls | `TiptapEditor.tsx`, `components/` |
| Tiptap extensions, Markdown rules, or editor commands | `index.hooks.ts`, `extensions/`, `markdown.ts` |
| Styles, spacing, and visual overrides | `TiptapEditor.css`, `TiptapEditorCodeTheme.css` |
| Default theme palettes and CSS variables | `palette.ts` |
| UI copy and locales (`ko`, `en`) | `labels.json`, `labels.ts` |
| Code syntax highlighting languages and bundle size | `lowlight.ts`, `constants.ts`, `components/CodeBlockNodeView.tsx` |
| Mermaid preview rendering and theme defaults | `components/MermaidPreview.tsx`, `documentCode.ts` |
| SVG toolbar icons | `icons/` |

[Template dependency metadata](../../templates/tiptap-editor/dependencies.json) lists the runtime imports the CLI adds to the consumer manifest. It is not copied with the editor. The root [package.json](../../package.json) is for the CLI itself.

The CLI preserves compatible dependency declarations and reports conflicts before copying files or changing the manifest. A required runtime package must be in `dependencies` or, for a library, be a non-optional peer. Dev-only and optional declarations do not satisfy runtime imports. Tiptap ranges must include the release pinned by the template; keep the resolved Tiptap packages on the same release. Other ranges must stay within supported versions, so Mermaid 10 or 11 must be upgraded separately.

This project is distributed through Git rather than npm or GitHub Packages. The CLI does not install dependencies, change a consumer lockfile directly, or update a previously copied editor. Re-copy only after reviewing local changes, or port the relevant updates into the consumer.

## Maintenance

See the [verification commands](../../README.md#local-verification) for what to run during development. Before merging, run `pnpm test` and review visual regression evidence for changed UI.

```sh
TIPTAP_EDITOR_SMOKE_ARTIFACT_DIR="$PWD/.artifacts/visual-regression/tiptap-editor-kit" pnpm smoke:vite
```

Use the same viewport to compare screenshots. Tests rebuild `.tmp/smoke-vite`. To preview all code languages and document features, run `pnpm dev` and select **Load full sample**. That demo uses `.tmp/demo-vite` and does not require a prior test run. See [AGENTS.md](../../AGENTS.md) for repository workflow and [HANDOFF.md](../HANDOFF.md) for active architecture notes and future improvement tasks.

## License

[MIT](../../LICENSE). Notices for bundled local SVG icon components (Lucide and Radix Icons) are included in [THIRD_PARTY_NOTICES.md](../../THIRD_PARTY_NOTICES.md) and copied into consumer projects as `LICENSE` inside the generated editor folder. Consumer apps that redistribute built bundles should also review transitive dependency licenses (for example, Mermaid 12's transitive `elkjs` dependency under `EPL-2.0 OR GPL-3.0-or-later`).
