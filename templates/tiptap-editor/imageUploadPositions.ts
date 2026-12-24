import type {Editor} from '@tiptap/core';
import {closeHistory} from '@tiptap/pm/history';
import {TextSelection, type Transaction} from '@tiptap/pm/state';

import {typingParagraph} from './extensions/EditorTrailingNode';

interface ImageInsertion {
  order: number;
  position: number;
  before: number;
  after: number;
}

const insertionKey = 'tiptap:image-insertion';
export const resetImageUploadsMeta = 'tiptap:reset-image-uploads';

export function mapImagePosition(tr: Transaction, position: number, order: number) {
  const inserted: ImageInsertion | undefined = tr.getMeta(insertionKey);
  // Retried files can finish in any order. Keep earlier slots before this image.
  if (inserted?.position === position) {
    return order < inserted.order ? inserted.before : inserted.after;
  }
  const mapped = tr.mapping.mapResult(position, -1);
  return mapped.deletedAcross ? null : mapped.pos;
}

export function insertUploadedImage(editor: Editor, order: number, position: number, src: string, alt: string) {
  const {state} = editor;
  const type = state.schema.nodes.image;
  if (!type) return false;
  const image = type.create({src, alt});
  const tr = closeHistory(state.tr).replaceRangeWith(position, position, image);
  // ProseMirror can split a paragraph, or fit a block just outside its boundary.
  let before = -1;
  tr.mapping.maps[0]?.forEach((_start, _end, from, to) => {
    tr.doc.nodesBetween(from, to, (node, pos) => {
      if (node === image) before = pos;
    });
  });
  if (before < 0) return false;
  const after = before + image.nodeSize;
  const {selection} = state;
  if (selection.empty && selection.from === position && !image.isInline && editor.isEditable) {
    const $from = selection.$from;
    const $after = tr.doc.resolve(after);
    const next = $after.nodeAfter;
    const paragraph = state.schema.nodes.paragraph;
    // Allow typing a caption without moving into an existing following paragraph.
    if (paragraph && (!next?.isTextblock || ($from.pos === $from.end() && next.content.size))
      && $after.parent.canReplaceWith($after.index(), $after.index(), paragraph)) {
      tr.insert(after, typingParagraph(paragraph));
    }
    if (tr.doc.resolve(after).nodeAfter?.isTextblock) {
      tr.setSelection(TextSelection.create(tr.doc, after + 1));
    }
  }
  tr.setMeta(insertionKey, {position, order, before, after} satisfies ImageInsertion);
  editor.view.dispatch(tr);
  return editor.state.doc !== state.doc;
}
