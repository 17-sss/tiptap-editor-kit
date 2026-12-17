import {Extension, type EditorEvents} from '@tiptap/core';
import {skipTrailingNodeMeta} from '@tiptap/extensions';
import {Fragment, type Node, type NodeType} from '@tiptap/pm/model';
import {Plugin} from '@tiptap/pm/state';
import {Decoration, DecorationSet} from '@tiptap/pm/view';

const trailingMeta = 'tiptap:typing-paragraph';
const generated = new WeakSet<Node['attrs']>();

export function typingParagraph(paragraph: NodeType) {
  // Give this paragraph its own attrs object. ProseMirror keeps it when copying
  // the node for a text edit or Undo. A new paragraph gets a fresh object.
  const node = paragraph.create({});
  generated.add(node.attrs);
  return node;
}

function typingTail(doc: Node) {
  const last = doc.lastChild;
  return doc.childCount > 1 && last?.type.name === 'paragraph' && !last.content.size && generated.has(last.attrs) ? last : null;
}

export function documentForExport(doc: Node) {
  // Caption inputs can also sit between blocks, inside a list or in a cell.
  // Keep authored blank paragraphs and avoid copying unchanged subtrees.
  if (doc.isLeaf || doc.isTextblock) return doc;
  let children: Node[] | undefined;
  doc.forEach((child, _offset, index) => {
    const empty = child.type.name === 'paragraph' && !child.content.size && generated.has(child.attrs);
    const omit = empty && ((index > 0 && doc.child(index - 1).type.name === 'image') ||
      (doc.type === doc.type.schema.topNodeType && child === typingTail(doc)));
    const next = omit ? null : documentForExport(child);
    if (next !== child) children ??= doc.content.content.slice(0, index);
    if (next) children?.push(next);
  });
  return children ? doc.copy(Fragment.fromArray(children)) : doc;
}

export function hasContentChange({transaction, appendedTransactions}: EditorEvents['transaction']) {
  return transaction.docChanged || appendedTransactions.some((tr) => tr.docChanged && !tr.getMeta(trailingMeta));
}

export const EditorTrailingNode = Extension.create({
  name: 'trailingNode',
  addProseMirrorPlugins() {
    const editor = this.editor;
    return [new Plugin({
      appendTransaction(transactions, _previous, state) {
        const {doc, schema} = state;
        const paragraph = schema.nodes.paragraph;
        if (!editor.isEditable || !paragraph || doc.lastChild?.type === paragraph ||
            transactions.some((tr) => tr.getMeta(skipTrailingNodeMeta))) return null;
        const tr = state.tr.insert(doc.content.size, typingParagraph(paragraph)).setMeta(trailingMeta, true);
        if (!transactions.some((item) => item.docChanged)) tr.setMeta('addToHistory', false);
        return tr;
      },
      props: {
        decorations({doc}) {
          // A preview of an existing editor keeps its document and history intact.
          const last = typingTail(doc);
          if (!last) return null;
          const end = doc.content.size;
          return DecorationSet.create(doc, [
            Decoration.node(end - last.nodeSize, end, {'data-tiptap-trailing': 'true'}),
          ]);
        },
      },
    })];
  },
});
