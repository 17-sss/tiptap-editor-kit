import type {Editor, JSONContent} from '@tiptap/core';

import '@tiptap/markdown';

export const MAX_MARKDOWN_FILE_SIZE_MB = 2;
export const MAX_MARKDOWN_IMPORT_SIZE = MAX_MARKDOWN_FILE_SIZE_MB * 1024 * 1024;

const markdownLink = /\[[^\]\r\n]+\][ \t]*(?:\(|\[)|^ {0,3}\[[^\]\r\n]+\]:|<(?:[a-z][a-z\d+.-]*:[^ <>]+|[^ <>@]+@[^ <>@]+)>/im;

export function hasMarkdownFormatting(document: JSONContent, source: string) {
  const explicitLink = markdownLink.test(source);
  function hasFormatting(node: JSONContent): boolean {
    switch (node.type) {
      case 'text':
        return Boolean(node.marks?.some((mark) => mark.type !== 'link' || explicitLink));
      case 'doc':
      case 'paragraph':
        return Boolean(node.content?.some(hasFormatting));
      default:
        return true;
    }
  }
  return hasFormatting(document);
}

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
