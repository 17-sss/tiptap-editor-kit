import {Editor, type JSONContent} from '@tiptap/core';
import {closeHistory} from '@tiptap/pm/history';
import type {Node as ProseMirrorNode} from '@tiptap/pm/model';
import {Selection} from '@tiptap/pm/state';
import {columnResizingPluginKey} from '@tiptap/pm/tables';

import {parseDocumentFile} from './documentFiles';
import {resetImageUploadsMeta} from './imageUploadPositions';
import {tiptapEditorExtensions} from './index.hooks';
import {serializeMarkdownDocument} from './markdown';

function requireDocumentDom(apiName: string) {
  if (typeof document === 'undefined') {
    throw new Error(`${apiName} requires a DOM environment (document).`);
  }
}

function createConversionEditor() {
  return new Editor({
    element: null,
    extensions: tiptapEditorExtensions,
  });
}

/**
 * Convert a Tiptap JSON document (serialized JSON string or `JSONContent` object)
 * into a Markdown string using the editor's built-in schema and Markdown extensions.
 *
 * - Does not mount UI, but requires a DOM environment (`document` / `window`).
 * - Throws if the input is not valid JSON, does not match the editor document schema,
 *   or if the generated Markdown cannot be reparsed into a valid schema document.
 * - Always destroys the temporary headless `Editor` instance before returning or throwing.
 */
export function jsonToMarkdown(source: string | JSONContent): string {
  requireDocumentDom('jsonToMarkdown');
  if (typeof source !== 'string' && (!source || typeof source !== 'object' || Array.isArray(source))) {
    throw new TypeError('Expected a Tiptap JSON string or document object.');
  }

  const editor = createConversionEditor();
  try {
    const serialized = typeof source === 'string' ? source : JSON.stringify(source);
    const doc = parseDocumentFile(editor, 'json', serialized);
    const markdown = serializeMarkdownDocument(editor, doc);
    const reparsed = editor.schema.nodeFromJSON(parseDocumentFile(editor, 'markdown', markdown));
    reparsed.check();
    return markdown;
  } finally {
    editor.destroy();
  }
}

/**
 * Parse a Markdown string into a validated ProseMirror document `Node` using the
 * editor's built-in schema and Markdown extensions.
 *
 * - Does not mount UI, but requires a DOM environment (`document` / `window`).
 * - Throws if `source` is not a string or cannot be parsed into a valid document.
 * - Always destroys the temporary headless `Editor` instance before returning or throwing.
 */
export function markdownToDocument(source: string): ProseMirrorNode {
  requireDocumentDom('markdownToDocument');
  if (typeof source !== 'string') {
    throw new TypeError('Expected a Markdown string.');
  }

  const editor = createConversionEditor();
  try {
    const doc = editor.schema.nodeFromJSON(parseDocumentFile(editor, 'markdown', source));
    doc.check();
    return doc;
  } finally {
    editor.destroy();
  }
}

/**
 * Replace the contents of a live Tiptap `editor` with parsed Markdown as a single
 * undoable history step while preserving earlier undo history.
 *
 * - Requires an active, non-destroyed `Editor` with Markdown enabled.
 * - Throws without modifying the current document, undo history, or pending uploads
 *   if validation or parsing fails.
 * - Cancels in-flight image uploads via transaction metadata so late completions
 *   cannot insert images into the replaced document.
 */
export function importMarkdown(editor: Editor, source: string): void {
  if (!editor || editor.isDestroyed) {
    throw new Error('Cannot import Markdown into a destroyed editor.');
  }
  if (typeof source !== 'string') {
    throw new TypeError('Expected a Markdown string.');
  }
  if (!editor.markdown) {
    throw new Error('Markdown is not enabled for this editor.');
  }

  const doc = editor.schema.nodeFromJSON(parseDocumentFile(editor, 'markdown', source));
  doc.check();

  const tr = closeHistory(editor.state.tr).replaceWith(
    0,
    editor.state.doc.content.size,
    doc.content,
  );
  tr.setMeta(resetImageUploadsMeta, true);
  tr.setMeta(columnResizingPluginKey, {setHandle: -1});
  editor.view.dispatch(tr.setSelection(Selection.atStart(tr.doc)).scrollIntoView());
  editor.view.dispatch(closeHistory(editor.state.tr));
  if (editor.view.dom?.isConnected) {
    editor.view.focus();
  }
}
