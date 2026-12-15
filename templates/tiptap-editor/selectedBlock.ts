import {isNodeActive, type Command, type Range} from '@tiptap/core';
import {closeHistory} from '@tiptap/pm/history';
import type {Node} from '@tiptap/pm/model';
import {TextSelection} from '@tiptap/pm/state';
import {CellSelection} from '@tiptap/pm/tables';
import {canSplit, findWrapping, Transform} from '@tiptap/pm/transform';

type Block = 'blockquote' | 'callout' | 'codeBlock';

// setBlockType converts hard breaks to newlines but drops other inline nodes.
export function canConvertToCode(doc: Node, {from, to}: Range) {
  let allowed = true;
  doc.nodesBetween(from, to, (block) => {
    if (!allowed) return false;
    if (!block.isTextblock) return;
    allowed = block.content.content.every((node) => node.isText || node.type.name === 'hardBreak');
    return false;
  });
  return allowed;
}

export function applySelectedBlock(name: Block, attrs?: Record<string, string>): Command {
  return ({state, tr, dispatch, commands}) => {
    const type = state.schema.nodes[name];
    const {selection} = tr;
    if (!type || selection instanceof CellSelection) return false;

    const active = isNodeActive(state, type);
    function applyToBlocks() {
      if (name === 'codeBlock' && !canConvertToCode(tr.doc, selection)) return false;
      if (dispatch) closeHistory(tr);
      if (name === 'codeBlock') {
        return attrs ? commands.setCodeBlock?.({language: attrs.language}) ?? false : commands.toggleCodeBlock?.() ?? false;
      }
      if (name === 'blockquote') return commands.toggleBlockquote?.() ?? false;
      if (!active) return commands.wrapIn(type, attrs);
      return attrs ? commands.updateAttributes(type, attrs) : commands.lift(type);
    }

    if (!(selection instanceof TextSelection) || selection.empty) return applyToBlocks();
    const {$from, $to, from, to} = selection;
    // Do not cut through different list items, table cells or nested containers.
    if ($from.depth !== $to.depth || $from.sharedDepth(to) < $from.depth - 1) return false;
    if (active || (from === $from.start() && to === $to.end())) return applyToBlocks();

    // A drag can include a paragraph boundary without any of its text.
    const start = from === $from.end() ? $from.after() + 1 : from;
    const end = to === $to.start() ? $to.before() - 1 : to;
    if (start >= end) return false;
    const parent = $from.node(-1);
    for (let index = $from.index(-1); index <= $to.index(-1); index++) {
      if (!['paragraph', 'heading'].includes(parent.child(index).type.name)) return false;
    }

    // Validate the complete edit before changing the shared command transaction.
    const edit = new Transform(tr.doc);
    for (const pos of [$to, $from]) {
      if (!pos.parentOffset || pos.parentOffset === pos.parent.content.size) continue;
      const {type, attrs} = pos.parent;
      const after = attrs.id == null ? undefined : [{type, attrs: {...attrs, id: null}}];
      if (!canSplit(edit.doc, pos.pos, 1, after)) return false;
      edit.split(pos.pos, 1, after);
    }
    const left = edit.mapping.map(start, 1);
    const right = edit.mapping.map(end, -1);
    const range = edit.doc.resolve(left).blockRange(edit.doc.resolve(right));
    if (!range) return false;

    if (name === 'codeBlock') {
      if (!canConvertToCode(edit.doc, {from: left, to: right})) return false;
      for (let index = range.startIndex; index < range.endIndex; index++) {
        if (!range.parent.canReplaceWith(index, index + 1, type)) return false;
      }
      edit.setBlockType(left, right, type, attrs);
    } else {
      const wrappers = findWrapping(range, type, attrs);
      if (!wrappers) return false;
      edit.wrap(range, wrappers);
    }

    if (dispatch) {
      closeHistory(tr);
      for (const step of edit.steps) tr.step(step);
      const from = edit.mapping.map(start, 1);
      const to = edit.mapping.map(end, -1);
      const backwards = selection.anchor > selection.head;
      tr.setSelection(TextSelection.create(tr.doc, backwards ? to : from, backwards ? from : to)).scrollIntoView();
    }
    return true;
  };
}
