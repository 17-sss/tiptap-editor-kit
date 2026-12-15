import {TrailingNode} from '@tiptap/extensions';
import type {EditorEvents} from '@tiptap/core';
import type {Node} from '@tiptap/pm/model';
import {Plugin} from '@tiptap/pm/state';
import {Decoration, DecorationSet} from '@tiptap/pm/view';

const trailingMeta = 'tiptap:typing-paragraph';
const generated = new WeakSet<Node>();

export function typingParagraph(node: Node) {
  generated.add(node);
  return node;
}

export function hasContentChange({transaction, appendedTransactions}: EditorEvents['transaction']) {
  return transaction.docChanged || appendedTransactions.some((tr) => tr.docChanged && !tr.getMeta(trailingMeta));
}

export const EditorTrailingNode = TrailingNode.extend({
  addProseMirrorPlugins() {
    const editor = this.editor;
    return (this.parent?.() ?? []).map((plugin) => new Plugin({
      ...plugin.spec,
      appendTransaction(transactions, previous, state) {
        if (!editor.isEditable) return null;
        const tr = plugin.spec.appendTransaction?.call(plugin, transactions, previous, state);
        if (tr?.doc.lastChild) {
          typingParagraph(tr.doc.lastChild);
          tr.setMeta(trailingMeta, true);
          if (!transactions.some((item) => item.docChanged)) tr.setMeta('addToHistory', false);
        }
        return tr;
      },
      props: {
        ...plugin.spec.props,
        decorations({doc}) {
          // A preview of an existing editor keeps its document and history intact.
          // Only the exact paragraph created for typing can be hidden.
          const last = doc.lastChild;
          if (!last || !generated.has(last)) return null;
          const end = doc.content.size;
          return DecorationSet.create(doc, [
            Decoration.node(end - last.nodeSize, end, {'data-tiptap-trailing': 'true'}),
          ]);
        },
      },
    }));
  },
});
