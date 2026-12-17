import type {Editor, JSONContent} from '@tiptap/core';
import {DOMParser as ProseMirrorDOMParser} from '@tiptap/pm/model';
import katex from 'katex';

import {createChangePayload} from './changePayload';
import {styleDocumentCode} from './documentCode';
import {resolveHeadingLinks, sanitizeDocumentHtml} from './documentHtml';
import {styleDocument, styleDocumentBlocks} from './documentStyles';
import {parseMarkdownDocument} from './markdown';

export type TiptapDocumentFormat = 'markdown' | 'json' | 'html';

export const DOCUMENT_FILE_TYPES = {
  markdown: {extension: '.md', accept: ['.md', '.markdown'], mime: 'text/markdown'},
  json: {extension: '.json', accept: ['.json'], mime: 'application/json'},
  html: {extension: '.html', accept: ['.html', '.htm'], mime: 'text/html'},
} as const;

// Opening replaces a document. A drop can insert several files into an existing draft.
export const MAX_DOCUMENT_FILE_SIZE = 64 * 1024 * 1024;
export const MAX_DOCUMENT_DROP_SIZE = 32 * 1024 * 1024;

const documentFormats = Object.keys(DOCUMENT_FILE_TYPES) as TiptapDocumentFormat[];
const htmlDocumentMarker = 'data-tiptap-document';

// Ordinary HTML fragments still use the editor's normal whitespace handling.
// parseDocumentFile verifies the wrapper after sanitizing the document.
export function isSavedHtmlDocument(source: string) {
  return /^\s*<!doctype html>/i.test(source) && source.includes(`${htmlDocumentMarker}="1"`);
}

export function getDocumentFileAccept(markdownEnabled: boolean) {
  return documentFormats
    .filter((format) => format !== 'markdown' || markdownEnabled)
    .flatMap((format) => DOCUMENT_FILE_TYPES[format].accept)
    .join(',');
}

export function getDocumentFileFormat(name: string) {
  const extension = /\.[^.]+$/.exec(name.toLowerCase())?.[0];
  return documentFormats.find((format) => DOCUMENT_FILE_TYPES[format].accept.some((suffix) => suffix === extension));
}

export function parseDocumentFile(editor: Editor, format: TiptapDocumentFormat, source: string): JSONContent {
  const text = source.replace(/^\uFEFF/, '');
  if (format === 'markdown') return parseMarkdownDocument(editor, text);

  let parsed;
  if (format === 'json') {
    parsed = editor.schema.nodeFromJSON(JSON.parse(text));
  } else {
    const fragment = sanitizeDocumentHtml(text);
    const root = fragment.firstElementChild;
    // Our compact HTML has no formatting whitespace between elements.
    const ownDocument = root?.getAttribute(htmlDocumentMarker) === '1' &&
      Array.from(fragment.childNodes).every((child) => child === root || (child.nodeType === 3 && !child.textContent?.trim()));
    parsed = ProseMirrorDOMParser.fromSchema(editor.schema).parse(ownDocument ? root : fragment, {
      preserveWhitespace: ownDocument ? 'full' : undefined,
    });
  }

  if (parsed.type !== editor.schema.topNodeType) throw new Error('Expected a Tiptap document.');
  parsed.check();
  return parsed.toJSON();
}

export class DocumentReadError extends Error {
  readonly reason: 'unsupported' | 'oversized';

  constructor(reason: DocumentReadError['reason']) {
    super(reason);
    this.reason = reason;
  }
}

export async function readDocumentFile(editor: Editor, file: File) {
  const format = getDocumentFileFormat(file.name);
  if (!format || (format === 'markdown' && !editor.markdown)) throw new DocumentReadError('unsupported');
  if (file.size > MAX_DOCUMENT_FILE_SIZE) throw new DocumentReadError('oversized');
  const source = new TextDecoder('utf-8', {fatal: true}).decode(await file.arrayBuffer());
  return {format, content: parseDocumentFile(editor, format, source)};
}

export function serializeDocumentFile(editor: Editor, format: TiptapDocumentFormat, fileName: string, tableLabel?: string): string {
  if (format === 'json') return JSON.stringify(createChangePayload(editor).json, null, 2) + '\n';
  if (format === 'markdown') {
    if (!editor.markdown) throw new Error('Markdown is not enabled for this editor.');
    const source = editor.getMarkdown();
    return source.endsWith('\n') ? source : source + '\n';
  }

  const doc = document.implementation.createHTMLDocument();
  doc.title = fileName;
  const charset = doc.createElement('meta');
  charset.setAttribute('charset', 'utf-8');
  doc.head.prepend(charset);
  const viewport = doc.createElement('meta');
  viewport.name = 'viewport';
  viewport.content = 'width=device-width, initial-scale=1';
  doc.head.append(viewport);
  styleDocument(doc, editor.view.dom);
  const content = doc.createElement('div');
  content.setAttribute(htmlDocumentMarker, '1');
  content.append(sanitizeDocumentHtml(createChangePayload(editor).html));
  doc.body.append(content);
  const headings = content.querySelectorAll('h1[id],h2[id],h3[id],h4[id],h5[id],h6[id]');
  resolveHeadingLinks(content, new Set(Array.from(headings, heading => heading.id)));
  styleDocumentBlocks(content, tableLabel);
  styleDocumentCode(content, editor.view.dom);

  // Native MathML keeps the downloaded file readable without CSS, scripts, or a CDN.
  for (const node of doc.body.querySelectorAll<HTMLElement>('[data-type="inline-math"],[data-type="block-math"]')) {
    katex.render(node.dataset.latex ?? '', node, {
      output: 'mathml',
      displayMode: node.dataset.type === 'block-math',
      throwOnError: false,
      trust: false,
    });
  }
  return '<!doctype html>\n' + doc.documentElement.outerHTML + '\n';
}
