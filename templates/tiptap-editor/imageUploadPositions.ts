import type {Editor} from '@tiptap/core';
import {closeHistory} from '@tiptap/pm/history';
import {TextSelection, type Transaction} from '@tiptap/pm/state';
import {ReplaceAroundStep} from '@tiptap/pm/transform';

import {typingParagraph} from './extensions/EditorTrailingNode';

interface ImageInsertion {
  order: number;
  position: number;
  insertPos: number;
  before: number;
  after: number;
}

const insertionKey = 'tiptap:image-insertion';
export const resetImageUploadsMeta = 'tiptap:reset-image-uploads';

function mapDetailsSummaryPosition(tr: Transaction, position: number) {
  let pos = position;
  for (let index = 0; index < tr.steps.length; index += 1) {
    const step = tr.steps[index];
    const map = tr.mapping.maps[index];
    const direct = map.mapResult(pos, -1);
    if (!direct.deletedAcross) {
      pos = direct.pos;
      continue;
    }
    if (!(step instanceof ReplaceAroundStep)) return null;

    const docBefore = tr.docs[index];
    const nodeBefore = docBefore?.nodeAt(step.from);
    const replacementFirst = step.slice.content.firstChild;

    // Unwrapping details: detailsSummary inline content moves to a leading paragraph (-1 offset),
    // or an empty detailsSummary unwraps directly into the first body block.
    if (nodeBefore?.type.name === 'details' && nodeBefore.childCount >= 2) {
      const summary = nodeBefore.child(0);
      const summaryStart = step.from + 2;
      const summaryEnd = step.from + summary.nodeSize;
      if (pos >= summaryStart && pos <= summaryEnd) {
        if (replacementFirst?.type.name === 'paragraph' && summary.content.eq(replacementFirst.content)) {
          pos = step.from + 1 + (pos - summaryStart);
          continue;
        }
        if (step.slice.size === 0 && summary.content.size === 0) {
          const firstBody = nodeBefore.child(1);
          pos = firstBody.isTextblock ? step.from + 1 : step.from;
          continue;
        }
      }
    }

    // Undoing unwrap: leading paragraph inline content moves back into detailsSummary (+1 offset).
    if (
      nodeBefore?.type.name === 'paragraph' &&
      replacementFirst?.type.name === 'details' &&
      replacementFirst.childCount >= 1
    ) {
      const summary = replacementFirst.child(0);
      const paraStart = step.from + 1;
      const paraEnd = step.from + nodeBefore.nodeSize - 1;
      if (pos >= paraStart && pos <= paraEnd && nodeBefore.content.eq(summary.content)) {
        pos = step.from + 2 + (pos - paraStart);
        continue;
      }
    }

    return null;
  }
  return pos;
}

export function mapImagePosition(tr: Transaction, position: number, order: number) {
  const inserted: ImageInsertion | undefined = tr.getMeta(insertionKey);
  // Retried files can finish in any order. Keep earlier slots before this image,
  // including uploads requested inside <summary> whose insertion normalized to the body boundary.
  if (inserted && (inserted.position === position || inserted.insertPos === position)) {
    return order < inserted.order ? inserted.before : inserted.after;
  }
  const mapped = tr.mapping.mapResult(position, -1);
  if (!mapped.deletedAcross) return mapped.pos;
  return mapDetailsSummaryPosition(tr, position);
}

export function insertUploadedImage(editor: Editor, order: number, position: number, src: string, alt: string) {
  const {state} = editor;
  const type = state.schema.nodes.image;
  if (!type) return false;
  const image = type.create({src, alt});
  // A block image cannot live inside <summary> without splitting the enclosing <details>.
  // Normalize summary insertion points to the start of the disclosure body right after <summary>.
  const $resolved = state.doc.resolve(position);
  const insertPos = $resolved.parent.type.name === 'detailsSummary' ? $resolved.after() : position;
  const tr = closeHistory(state.tr).replaceRangeWith(insertPos, insertPos, image);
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
  tr.setMeta(insertionKey, {position, insertPos, order, before, after} satisfies ImageInsertion);
  editor.view.dispatch(tr);
  return editor.state.doc !== state.doc;
}
