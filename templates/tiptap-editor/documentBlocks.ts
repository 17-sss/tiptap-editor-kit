import type {Editor, JSONContent} from '@tiptap/core';
import {closeHistory} from '@tiptap/pm/history';

export function insertDocumentBlocks(
  editor: Editor,
  blocks: JSONContent[] | undefined,
  drop?: {position: number; updateSelection: boolean},
) {
  // A nearby selection can span a whole image, rule or formula. A drop only inserts.
  const {doc, selection} = editor.state;
  const $from = drop ? doc.resolve(drop.position) : selection.$from;
  if (!blocks?.length || $from.parent.type.spec.code) return false;

  const [block] = blocks;
  // Only unwrap inline content. A paragraph's alignment belongs to its block.
  const content = blocks.length === 1 && block.type === 'paragraph' && !block.attrs?.textAlign &&
    $from.parent.inlineContent && (drop || $from.sameParent(selection.$to)) ? block.content : blocks;
  if (!content?.length) return false;
  if (!drop) return editor.commands.insertContent(content);
  const inserted = editor.commands.command(({tr, commands}) => {
    // A drop is a separate edit. A pending typing style belongs to the current caret.
    const {storedMarks} = tr;
    // An empty set also prevents plain text from inheriting a link at the drop point.
    closeHistory(tr).setStoredMarks([]);
    const ok = commands.insertContentAt(drop.position, content, {updateSelection: drop.updateSelection});
    if (!ok || !drop.updateSelection) tr.setStoredMarks(storedMarks);
    return ok;
  });
  if (inserted && !editor.isDestroyed) editor.view.dispatch(closeHistory(editor.state.tr));
  return inserted;
}
