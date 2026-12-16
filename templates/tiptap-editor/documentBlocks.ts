import type {Editor, JSONContent} from '@tiptap/core';
import {closeHistory} from '@tiptap/pm/history';
import {Selection} from '@tiptap/pm/state';

export function insertDocumentBlocks(
  editor: Editor,
  blocks: JSONContent[] | undefined,
  drop?: {position: number; updateSelection: boolean},
) {
  const selection = drop ? Selection.near(editor.state.doc.resolve(drop.position)) : editor.state.selection;
  const {$from, $to} = selection;
  if (!blocks?.length || $from.parent.type.spec.code) return false;

  const [block] = blocks;
  // Only unwrap inline content. A paragraph's alignment belongs to its block.
  const content = blocks.length === 1 && block.type === 'paragraph' && !block.attrs?.textAlign &&
    $from.parent.inlineContent && $from.sameParent($to) ? block.content : blocks;
  if (!content?.length) return false;
  if (!drop) return editor.commands.insertContent(content);
  const {from, to} = selection;
  const inserted = editor.commands.command(({tr, commands}) => {
    // A drop is a separate edit. A pending typing style belongs to the current caret.
    const {storedMarks} = tr;
    closeHistory(tr).setStoredMarks(null);
    const ok = commands.insertContentAt({from, to}, content, {updateSelection: drop.updateSelection});
    if (storedMarks && (!ok || !drop.updateSelection)) tr.setStoredMarks(storedMarks);
    return ok;
  });
  if (inserted && !editor.isDestroyed) editor.view.dispatch(closeHistory(editor.state.tr));
  return inserted;
}
