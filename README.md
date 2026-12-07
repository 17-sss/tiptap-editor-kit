# tiptap-editor

Private source-copy CLI for installing a standalone React + Tiptap editor into another project.

The command copies editable editor source into the consumer project, adds missing runtime dependencies to the applicable `package.json`, and leaves the generated code under consumer ownership. It is not a published component package and does not run dependency installation automatically.

## Design goals

- **Source ownership**: generated files live in the target repository and can be modified directly.
- **Private-first distribution**: designed for private Git SSH usage through `npx --package`.
- **Standalone runtime**: generated code uses explicit public dependencies and local utilities.
- **Local icons and labels**: toolbar icons, Korean labels, and English labels are copied with the editor.
- **Scoped styling**: native CSS is scoped under `.tiptap-editor-root` with local CSS variables.
- **Explicit installation**: the CLI updates package metadata and prints the install command without executing it.

## Usage

From a consumer React project:

```sh
npx --package git+ssh://git@github.com/OWNER/tiptap-editor.git tiptap-editor add
```

Replace `OWNER` with the GitHub user or organization that owns the repository.

Local development usage:

```sh
pnpm install
node ./bin/tiptap-editor.js add \
  --cwd ../consumer-app \
  --path src/components/TiptapEditor
```

Options:

```sh
tiptap-editor add --dry-run
tiptap-editor add --overwrite
tiptap-editor add --cwd ./apps/admin --path src/shared/TiptapEditor
tiptap-editor add --cwd . --path apps/admin/src/components/TiptapEditor
tiptap-editor add --cwd . --path apps/admin/src/components/TiptapEditor --package-json apps/admin/package.json
```

The CLI copies the full template folder, updates missing dependencies in the target `package.json`, and prints the detected follow-up command (`pnpm install`, `yarn install`, `bun install`, or `npm install`).

### Monorepo package.json selection

By default, dependency metadata is written to the closest `package.json` found by walking upward from the destination folder until `--cwd`:

```sh
tiptap-editor add \
  --cwd . \
  --path apps/admin/src/components/TiptapEditor
```

When `apps/admin/package.json` exists, that file is updated instead of the workspace root manifest. Use `--package-json <path>` when the destination does not provide enough information to select the intended manifest.

The install hint includes the directory to run it from. Starting at the updated package, the CLI checks parent directories for package-manager markers up to the Git root. A pnpm workspace is recognized via `pnpm-workspace.yaml` even before its first lockfile is generated.

After copying and installing dependencies, import the editor and CSS from the generated folder:

```tsx
import {TiptapEditor} from './components/TiptapEditor';
import './components/TiptapEditor/TiptapEditor.css';

export function Example() {
  return <TiptapEditor content="<p>Hello</p>" />;
}
```

Pass `documentKey` (for example, the record ID) when reusing the internal editor
across documents. Switching documents clears undo/redo and cancels pending image
uploads, even when both records contain the same content. Updates that echo the
editor's current HTML or JSON keep its history. If supplying your own `editor`,
manage that instance's document lifecycle separately.

### Open Markdown

Pass `contentType="markdown"` to load a Markdown string into the template-owned
editor. The default string input is still HTML; JSON content is accepted as before.

```tsx
<TiptapEditor contentType="markdown" content={'# Notes\n\n**Draft**'} />
```

Drop UTF-8 `.md`, `.json`, or `.html` files onto the editor to insert their
contents at the drop position. Files are read locally; relative links and image
URLs are not rewritten. Use **Open** in the document toolbar to replace the
document instead. The editor's `onChange` still returns HTML and JSON.

Copy Markdown source from a plain-text editor and paste it into the editor with
`Ctrl+V` (or `Cmd+V` on macOS). Recognizable Markdown becomes editor content;
rich HTML takes priority when present, and paste inside a code block stays
literal.

Markdown import recognizes inline math (`$...$` and `\(...\)`) and standalone
block math (`$$...$$` and `\[...\]`). Code blocks and inline code remain literal.
Select **Insert formula** in the editing toolbar to add a formula. Click an existing
formula, or select it and press `Enter`, to edit it with a live KaTeX preview.
Use `<!doctype html>` on the host page so KaTeX runs in standards mode.
The editor stores LaTeX in the document. The `onChange.html` fragment uses
`data-latex`; the document toolbar's HTML file includes rendered MathML.

### Document toolbar

Enable the opt-in document controls to show **Open**, **Save**, and **Save as**
after undo and redo in the editing toolbar. On narrow editors, scroll the toolbar
horizontally to reach the remaining tools. The controls open UTF-8 Markdown, Tiptap JSON, and HTML files
up to 32 MiB. Opening replaces the document and clears its editing history; the
editor confirms before discarding unsaved changes.

```tsx
<TiptapEditor documentToolbar documentName="Notes" />

<TiptapEditor
  documentToolbar
  documentKey={note.id}
  documentName={note.name}
  onSave={(file) => saveNote(note.id, file.json)}
  onSaveAs={(file) => createNote(file.fileName, file.json)}
/>
```

`onSave` and `onSaveAs` independently replace the corresponding local action.
Each receives `{fileName, format, markdown, html, json}` for the same revision;
return a promise when the host saves asynchronously. Rejection leaves the
document unsaved. `onChange` is still the editor change notification.

With no handler, the first **Save** and each **Save as** ask for a name, format,
and destination. Selecting a destination lets later saves write to that file.
Opening a file does not authorize writes to it. If the browser cannot offer a
destination picker, the editor asks the user to explicitly download a copy.
Use Tiptap JSON for a lossless editor round trip;
Markdown cannot represent all rich formatting. HTML files contain static MathML
and can be opened without an editor or CDN. External image URLs are not bundled.

### Style isolation

`TiptapEditor.css` includes the basic ProseMirror editing styles scoped to `.tiptap-editor-root`. The editor instance created by the template disables Tiptap's automatic CSS injection into `document.head`. If you pass in your own editor instance, set `injectCSS: false` on that instance too to avoid global rules.

The template uses the regular DOM by default, so host CSS can still style elements inside the editor. A consumer that needs a Shadow DOM boundary must load `TiptapEditor.css` and the KaTeX stylesheet (`katex/dist/katex.min.css`) inside its shadow root.

### Locale labels

The generated editor includes local `ko` and `en` label dictionaries:

```tsx
<TiptapEditor locale="ko" />
<TiptapEditor locale="en" />
```

Use `labels` to override selected strings for the active locale.

### Density scaling

Use the `density` prop to scale the editor's scoped CSS variables:

```tsx
<TiptapEditor density={0.9} />

<TiptapEditor
  density={{
    fontScale: 0.9,
    spacingScale: 0.8,
    componentScale: 0.8,
  }}
/>
```

A numeric value applies to all three scale families. Object form allows font, spacing, and component sizing to be configured independently. Missing, zero, negative, or non-finite values fall back to `1`.

## Generated files

`tiptap-editor add` writes a component tree similar to:

```txt
src/components/TiptapEditor/
  TiptapEditor.tsx
  TiptapEditor.css
  components/
  extensions/
  constants.ts
  functions.ts
  icons/
    IconBase.tsx
    index.ts
    ...
  index.hooks.ts
  index.ts
  json.d.ts
  labels.json
  labels.ts
  lowlight.ts
  palette.ts
  styles.ts
  types.ts
  utils.ts
```

`templates/tiptap-editor/dependencies.json` is CLI metadata and is not copied into the consumer project.

## Generated dependencies

The dependency list is stored in `templates/tiptap-editor/dependencies.json` and includes:

- Tiptap core and runtime packages.
- Extensions for code blocks, highlights, horizontal rules, images, links, lists, tables, text alignment, typography, Markdown, and mathematics.
- `radix-ui`, `lowlight`, `highlight.js`, `mermaid`, and `katex` for editor controls and rich content rendering.

Use Node.js 22.12 or later to install and build the generated editor with Mermaid 12. The source-copy CLI itself still supports Node.js 20 or later.

The CLI preserves compatible declarations. Required packages must be in
`dependencies` or be non-optional peers for a library; a dev-only or optional
declaration does not satisfy a runtime import. Tiptap declarations must include
the template's pinned release. Other runtime ranges must stay within the
supported range listed in the template (for example, an existing Mermaid 10 or
11 declaration must be upgraded separately). The CLI reports conflicts before
copying files or changing `package.json`. Keep resolved Tiptap packages on the
same release when installing.

## Feature set

- Light and dark themes with cookie persistence.
- Toolbar controls for history, headings, lists, blockquotes, code blocks, marks, colors, links, alignment, tables, images, callouts, and themes.
- Runtime `ko` and `en` locale switching with partial label overrides.
- Text color and highlight controls.
- Link editing and opening in a new tab.
- Sequential image uploads with file validation, progress, cancellation, and a base64 fallback. Custom `onImageUpload` handlers can report progress and receive an `AbortSignal`.
- Markdown import from files, strings, and the clipboard, with editable inline and block formulas.
- Alignable images and tables.
- Table actions and active-table decoration.
- Code blocks with lowlight languages, copy action, language selection, and Mermaid preview.
- Callout blocks with border, background, width, and unwrap controls.
- Content styling for editor nodes, density scaling, and readonly or view-only states.

## Local verification

```sh
pnpm check
pnpm smoke:copy
pnpm smoke:vite
pnpm test
```

- `check` validates CLI syntax, the template import graph, dependency metadata, and disallowed runtime icon imports.
- `smoke:copy` validates dry-run behavior, recursive copy, nested package selection, dependency mutation, conflicts, overwrite handling, and symlink safety.
- `smoke:vite` creates a temporary Vite React app, copies the editor, installs dependencies, builds the app, and runs browser checks for rendering and interactions.

## Visual regression workflow

Capture the desktop and mobile upload and link states with:

```sh
TIPTAP_EDITOR_SMOKE_ARTIFACT_DIR="$PWD/.artifacts/visual-regression/tiptap-editor" pnpm smoke:vite
```

Use the same viewport when comparing screenshots across changes.

## Boundaries

- No npm or GitHub Packages publishing.
- No public registry hosting.
- No automatic install or lockfile mutation from the CLI.
- No runtime icon package dependency; icons are local generated source.
- No framework-specific adapters in this iteration.
- No automatic updates after source copy; consumers own the generated files.

## Maintenance

1. Update editor behavior and local extensions.
2. Keep styles scoped to `.tiptap-editor-root`.
3. Update dependency metadata and smoke coverage together.
4. Run `pnpm test` and review visual regression artifacts before merging.
