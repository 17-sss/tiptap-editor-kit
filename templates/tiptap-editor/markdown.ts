import type {Editor, JSONContent} from '@tiptap/core';

import '@tiptap/markdown';

export function parseMarkdownDocument(editor: Editor, source: string): JSONContent {
  if (!editor.markdown) throw new Error('Markdown is not enabled for this editor.');

  const document = editor.markdown.parse(source.replace(/^\uFEFF/, ''));
  if (!document.content?.length) document.content = [{type: 'paragraph'}];
  editor.schema.nodeFromJSON(document).check();
  return document;
}

export function insertMarkdownBlocks(editor: Editor, blocks: JSONContent[] | undefined) {
  const {$from, $to} = editor.state.selection;
  if (!blocks?.length || $from.parent.type.spec.code) return false;

  const [block] = blocks;
  // A standalone Markdown paragraph wraps inline marks even when pasted mid-sentence.
  const content = blocks.length === 1 && block.type === 'paragraph' &&
    $from.parent.inlineContent && $from.sameParent($to) ? block.content : blocks;
  return Boolean(content?.length && editor.commands.insertContent(content));
}
