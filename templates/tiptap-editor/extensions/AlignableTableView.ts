import type {Node as ProseMirrorNode} from '@tiptap/pm/model';
import {TableView} from '@tiptap/pm/tables';
import type {EditorView} from '@tiptap/pm/view';

const objectTextAligns = ['left', 'center', 'right', 'justify'] as const;
type ObjectTextAlign = (typeof objectTextAligns)[number];

function getObjectTextAlign(node: ProseMirrorNode): ObjectTextAlign | null {
  const textAlign = node.attrs.textAlign;
  if (objectTextAligns.includes(textAlign)) return textAlign;
  return null;
}

/**
 * Bridges Tiptap's textAlign attribute to the resizable table node-view DOM.
 * The prosemirror-tables TableView does not re-apply arbitrary node attrs on update.
 */
export class AlignableTableView extends TableView {
  constructor(node: ProseMirrorNode, cellMinWidth: number, _view?: EditorView) {
    super(node, cellMinWidth);
    this.syncObjectAlignment(node);
  }

  update(node: ProseMirrorNode) {
    const didUpdate = super.update(node);
    if (didUpdate) this.syncObjectAlignment(node);
    return didUpdate;
  }

  private syncObjectAlignment(node: ProseMirrorNode) {
    this.dom.dataset.node = 'table';

    const textAlign = getObjectTextAlign(node);
    if (!textAlign) {
      delete this.table.dataset.tiptapTextAlign;
      delete this.dom.dataset.tiptapTextAlign;
      return;
    }

    this.table.dataset.tiptapTextAlign = textAlign;
    this.dom.dataset.tiptapTextAlign = textAlign;
  }
}
