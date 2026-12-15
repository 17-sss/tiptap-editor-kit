import type {Editor, JSONContent} from '@tiptap/core';
import {Selection} from '@tiptap/pm/state';

export function insertDocumentBlocks(editor: Editor, blocks: JSONContent[] | undefined, position?: number) {
  const selection = position === undefined ? editor.state.selection : Selection.near(editor.state.doc.resolve(position));
  const {$from, $to} = selection;
  if (!blocks?.length || $from.parent.type.spec.code) return false;

  const [block] = blocks;
  // Only unwrap inline content. A paragraph's alignment belongs to its block.
  const content = blocks.length === 1 && block.type === 'paragraph' && !block.attrs?.textAlign &&
    $from.parent.inlineContent && $from.sameParent($to) ? block.content : blocks;
  if (!content?.length) return false;
  if (position === undefined) return editor.commands.insertContent(content);
  return editor.chain().command(({tr}) => { tr.setSelection(selection); return true; }).insertContent(content).run();
}
