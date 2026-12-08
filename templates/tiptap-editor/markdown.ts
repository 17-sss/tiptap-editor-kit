import type {Editor, JSONContent} from '@tiptap/core';

import '@tiptap/markdown';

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
  if (editor.schema.nodes.inlineImage) normalizeMarkdownImages(document, editor);
  editor.schema.nodeFromJSON(document).check();
  return document;
}

function normalizeMarkdownImages(node: JSONContent, editor: Editor) {
  // Tiptap uses the block image node even for image tokens inside inline content.
  const inlineParent = node.type && editor.schema.nodes[node.type]?.inlineContent;
  for (const child of node.content ?? []) {
    if (inlineParent && child.type === 'image') child.type = 'inlineImage';
    normalizeMarkdownImages(child, editor);
  }
}
