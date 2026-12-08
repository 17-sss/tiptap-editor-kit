import type {Editor, JSONContent} from '@tiptap/core';
import {DOMParser as ProseMirrorDOMParser} from '@tiptap/pm/model';
import DOMPurify from 'dompurify';
import katex from 'katex';

import {parseMarkdownDocument} from './markdown';

export type TiptapDocumentFormat = 'markdown' | 'json' | 'html';

export const DOCUMENT_FILE_TYPES = {
  markdown: {extension: '.md', accept: ['.md', '.markdown'], mime: 'text/markdown'},
  json: {extension: '.json', accept: ['.json'], mime: 'application/json'},
  html: {extension: '.html', accept: ['.html', '.htm'], mime: 'text/html'},
} as const;

export const MAX_DOCUMENT_FILE_SIZE = 32 * 1024 * 1024;

const documentFormats = Object.keys(DOCUMENT_FILE_TYPES) as TiptapDocumentFormat[];

export function getDocumentFileAccept(markdownEnabled: boolean) {
  return documentFormats
    .filter((format) => format !== 'markdown' || markdownEnabled)
    .flatMap((format) => DOCUMENT_FILE_TYPES[format].accept)
    .join(',');
}

const sanitization = {
  USE_PROFILES: {html: true},
  ADD_TAGS: ['callout', 'emphasize-box'],
  FORBID_TAGS: ['style', 'form', 'title'],
};

function sanitizeDocumentHtml(source: string) {
  const fragment = DOMPurify.sanitize(source, {...sanitization, RETURN_DOM_FRAGMENT: true});
  if (!fragment) throw new Error('Could not sanitize the HTML document.');
  return fragment;
}

export function getDocumentFileFormat(name: string) {
  const extension = /\.[^.]+$/.exec(name.toLowerCase())?.[0];
  return documentFormats.find((format) => DOCUMENT_FILE_TYPES[format].accept.some((suffix) => suffix === extension));
}

export function parseDocumentFile(editor: Editor, format: TiptapDocumentFormat, source: string): JSONContent {
  const text = source.replace(/^\uFEFF/, '');
  if (format === 'markdown') return parseMarkdownDocument(editor, text);

  const parsed = format === 'json'
    ? editor.schema.nodeFromJSON(JSON.parse(text))
    : ProseMirrorDOMParser.fromSchema(editor.schema).parse(sanitizeDocumentHtml(text));

  if (parsed.type !== editor.schema.topNodeType) throw new Error('Expected a Tiptap document.');
  parsed.check();
  return parsed.toJSON();
}

export class DocumentReadError extends Error {
  constructor(readonly reason: 'unsupported' | 'oversized') {
    super(reason);
  }
}

export async function readDocumentFile(editor: Editor, file: File) {
  const format = getDocumentFileFormat(file.name);
  if (!format || (format === 'markdown' && !editor.markdown)) throw new DocumentReadError('unsupported');
  if (file.size > MAX_DOCUMENT_FILE_SIZE) throw new DocumentReadError('oversized');
  const source = new TextDecoder('utf-8', {fatal: true}).decode(await file.arrayBuffer());
  return {format, content: parseDocumentFile(editor, format, source)};
}

export function serializeDocumentFile(editor: Editor, format: TiptapDocumentFormat, fileName: string): string {
  if (format === 'json') return JSON.stringify(editor.getJSON(), null, 2) + '\n';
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
  const style = doc.createElement('style');
  style.textContent = 'body{max-width:70ch;margin:2rem auto;padding:0 1rem;font:1rem/1.6 system-ui,sans-serif;overflow-wrap:break-word}pre{overflow:auto;padding:1rem;background:#f1f3f5}img{max-width:100%;height:auto}table{border-collapse:collapse}th,td{border:1px solid #adb5bd;padding:.25rem .5rem}callout,emphasize-box{display:block;border:var(--tiptap-callout-border-width,1px) solid var(--tiptap-callout-border-color,#adb5bd);background:var(--tiptap-callout-background-color,transparent);padding:0 .75rem}';
  doc.head.append(style);
  doc.body.append(sanitizeDocumentHtml(editor.getHTML()));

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
