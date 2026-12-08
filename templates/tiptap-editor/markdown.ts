import {encodeHtmlEntities, type Editor, type JSONContent} from '@tiptap/core';

import '@tiptap/markdown';

const markdownLink = /\[[^\]\r\n]+\][ \t]*(?:\(|\[)|^ {0,3}\[[^\]\r\n]+\]:|<(?:[a-z][a-z\d+.-]*:[^ <>]+|[^ <>@]+@[^ <>@]+)>/im;
const blockTextMarker = /^( {0,3})(#{1,6}(?=[ \t]|$)|[-+](?=[ \t]|$)|-{2,}(?=[ \t]*$)|=+(?=[ \t]*$)|\d{1,9}[.)](?=[ \t]|$)|:::(?=[\w \t]|$))/gm;

export function renderMarkdownDestination(url: string, title?: string | null) {
  const destination = encodeHtmlEntities(url).replace(/\|/g, '&#124;').replace(/\\/g, '\\\\');
  const href = /\s/.test(destination) ? `<${destination}>` : destination.replace(/[()]/g, '\\$&');
  const label = title && encodeHtmlEntities(title).replace(/\|/g, '&#124;').replace(/[\\"]/g, '\\$&');
  return label ? `${href} "${label}"` : href;
}

export function serializeMarkdownDocument(editor: Editor) {
  if (!editor.markdown) throw new Error('Markdown is not enabled for this editor.');

  const doc = editor.getJSON();
  const source = JSON.stringify(doc);
  let prefix = '\uE000';
  while (source.includes(prefix)) prefix += '\uE000';

  // Protect text before rendering, then insert entities after Tiptap's own escaping.
  const protect = (character: string) => `${prefix}${character.charCodeAt(0)}\uE001`;
  function escapeText(node: JSONContent, parentType?: string): JSONContent {
    if (node.type === 'codeBlock' || node.marks?.some(({type}) => type === 'code')) return node;
    if (node.type === 'text' && node.text) {
      let text = node.text
        .replace(/[$[|]/g, protect)
        .replace(/==+/g, (match) => match.replace(/=/g, protect))
        .replace(blockTextMarker, (_match, indent: string, marker: string) => {
          if (/^\d/.test(marker)) return indent + marker.slice(0, -1) + protect(marker.slice(-1));
          return indent + protect(marker[0]) + marker.slice(1);
        });
      if (parentType === 'heading') text = text.replace(/#+(?=[ \t]*$)/, (match) => protect('#') + match.slice(1));
      if (node.marks?.some(({type}) => type === 'link')) {
        // Tiptap splits a link around an image. Keep the label's edge spaces in the link.
        text = text.replace(/^[ \t]+|[ \t]+$/g, (spaces) => spaces.replace(/./g, protect));
      } else {
        text = text.replace(/\b(?:https?:\/\/|www\.)|@(?=[\w-]+\.[a-z]{2,}\b)/gi, (match) => {
          if (match === '@') return protect('@');
          return match.replace(/[:.]/, protect);
        });
      }
      return {...node, text};
    }
    return node.content ? {...node, content: node.content.map((child) => escapeText(child, node.type))} : node;
  }

  return editor.markdown.serialize(escapeText(doc)).replace(new RegExp(`${prefix}(\\d+)\uE001`, 'g'), '&#$1;');
}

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
