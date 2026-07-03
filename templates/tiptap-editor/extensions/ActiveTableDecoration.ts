import {Extension} from '@tiptap/core';
import type {EditorState} from '@tiptap/pm/state';
import {Plugin, PluginKey} from '@tiptap/pm/state';
import {Decoration, DecorationSet} from '@tiptap/pm/view';

interface TableNodeRange {
  from: number;
  to: number;
}

function getActiveTableNodeRange(state: EditorState): TableNodeRange | null {
  const {$from, from, to} = state.selection;

  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const node = $from.node(depth);
    if (node.type.name !== 'table') continue;

    const tablePosition = $from.before(depth);
    return {from: tablePosition, to: tablePosition + node.nodeSize};
  }

  let tableRange: TableNodeRange | null = null;
  state.doc.descendants((node, position) => {
    if (tableRange) return false;
    if (node.type.name !== 'table') return true;

    const tableEndPosition = position + node.nodeSize;
    if (from >= position && to <= tableEndPosition) {
      tableRange = {from: position, to: tableEndPosition};
      return false;
    }

    return false;
  });

  return tableRange;
}

export const ActiveTableDecoration = Extension.create({
  name: 'activeTableDecoration',

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('activeTableDecoration'),
        props: {
          decorations(state) {
            const tableRange = getActiveTableNodeRange(state);
            if (!tableRange) return null;

            return DecorationSet.create(state.doc, [
              Decoration.node(tableRange.from, tableRange.to, {
                'data-tiptap-active-table': 'true',
              }),
            ]);
          },
        },
      }),
    ];
  },
});
