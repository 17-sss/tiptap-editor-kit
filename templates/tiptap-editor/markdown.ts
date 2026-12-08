import {encodeHtmlEntities, type Editor, type JSONContent} from '@tiptap/core';
import {DOMSerializer, Fragment, type Mark, type Schema} from '@tiptap/pm/model';

import '@tiptap/markdown';

import {isSafeHref} from './functions';

const markdownLink = /\[[^\]\r\n]+\][ \t]*(?:\(|\[)|^ {0,3}\[[^\]\r\n]+\]:|<(?:[a-z][a-z\d+.-]*:[^ <>]+|[^ <>@]+@[^ <>@]+)>/im;
const blockTextMarker = /^( {0,3})(#{1,6}(?=[ \t]|$)|[-+](?=[ \t]|$)|-{2,}(?=[ \t]*$)|=+(?=[ \t]*$)|\d{1,9}[.)](?=[ \t]|$)|:::(?=[\w \t]|$))/gm;
export const markdownInlineHtmlStart = '<samp data-tiptap-markdown-inline>';
export const markdownInlineHtmlEnd = '</samp>';

export function renderMarkdownDestination(url: string, title?: string | null) {
  const destination = encodeHtmlEntities(url).replace(/\|/g, '&#124;').replace(/\\/g, '\\\\');
  const href = /\s/.test(destination) ? `<${destination}>` : destination.replace(/[()]/g, '\\$&');
  const label = title && encodeHtmlEntities(title).replace(/\|/g, '&#124;').replace(/[\\"]/g, '\\$&');
  return label ? `${href} "${label}"` : href;
}

export function renderMarkdownAtomLink(node: JSONContent, content: string) {
  const link = node.marks?.find(({type}) => type === 'link');
  const href = link?.attrs?.href;
  return typeof href === 'string' && isSafeHref(href)
    ? `[${content}](${renderMarkdownDestination(href, link?.attrs?.title)})`
    : content;
}

export function serializeMarkdownDocument(editor: Editor) {
  if (!editor.markdown) throw new Error('Markdown is not enabled for this editor.');

  const doc = editor.getJSON();
  const source = JSON.stringify(doc);
  let prefix = '\uE000';
  while (source.includes(prefix)) prefix += '\uE000';

  // Insert literal text entities and inline HTML after Tiptap renders Markdown delimiters.
  const literals: string[] = [];
  const reserve = (literal: string) => `${prefix}${literals.push(literal) - 1}\uE001`;
  const protectedCharacters = new Map<string, string>();
  const protect = (character: string) => {
    const existing = protectedCharacters.get(character);
    if (existing) return existing;
    const placeholder = reserve(`&#${character.charCodeAt(0)};`);
    protectedCharacters.set(character, placeholder);
    return placeholder;
  };
  const literalCode = (node?: JSONContent) => node?.type === 'text' && node.marks?.some(({type}) => type === 'code');
  const inlineAtom = (node?: JSONContent) => node?.type === 'inlineImage' || node?.type === 'inlineMath';
  function inlineHtml(nodes: JSONContent[]): JSONContent {
    const element = document.createElement('samp');
    DOMSerializer.fromSchema(editor.schema).serializeFragment(
      Fragment.from(nodes.map((node) => editor.schema.nodeFromJSON(node))), {document}, element,
    );
    for (const math of element.querySelectorAll<HTMLElement>('[data-type="inline-math"]')) {
      math.textContent = `\(${math.dataset.latex ?? ''}\)`;
    }
    const html = element.innerHTML.replace(/[|\r\n]/g, (character) => `&#${character.charCodeAt(0)};`);
    return {type: 'text', text: reserve(markdownInlineHtmlStart + html + markdownInlineHtmlEnd)};
  }

  function escapeText(node: JSONContent, parentType?: string, previous?: JSONContent, next?: JSONContent): JSONContent {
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
      const linked = node.marks?.some(({type}) => type === 'link');
      if (node.marks?.length) {
        // Tiptap splits marks around inline atoms and moves edge spaces outside the mark.
        if (linked || inlineAtom(previous)) text = text.replace(/^[ \t]+/, (spaces) => spaces.replace(/./g, protect));
        if (linked || inlineAtom(next)) text = text.replace(/[ \t]+$/, (spaces) => spaces.replace(/./g, protect));
      }
      if (!linked) {
        text = text.replace(/\b(?:https?:\/\/|www\.)|@(?=[\w-]+\.[a-z]{2,}\b)/gi, (match) => {
          if (match === '@') return protect('@');
          return match.replace(/[:.]/, protect);
        });
      }
      return {...node, text};
    }
    if (!node.content) return node;
    const content: JSONContent[] = [];
    for (let index = 0; index < node.content.length; index += 1) {
      const child = node.content[index];
      if (literalCode(child)) {
        let end = index + 1;
        while (literalCode(node.content[end])) end += 1;
        // A backtick span cannot contain the markup for a link that covers only part of it.
        if (end > index + 1) {
          content.push(inlineHtml(node.content.slice(index, end)));
          index = end - 1;
          continue;
        }
      }
      const latex = child.attrs?.latex;
      if (child.type === 'inlineMath' && typeof latex === 'string' &&
          child.marks?.some(({type}) => type === 'link') && /[\[\]|]|\\\)/.test(latex)) {
        content.push(inlineHtml([child]));
      } else {
        content.push(escapeText(child, node.type, node.content[index - 1], node.content[index + 1]));
      }
    }
    return {...node, content};
  }

  return editor.markdown.serialize(escapeText(doc)).replace(new RegExp(`${prefix}(\\d+)\uE001`, 'g'), (_, index) => literals[Number(index)]);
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
  normalizeMarkdownMarks(document, editor.schema);
  editor.schema.nodeFromJSON(document).check();
  return document;
}

function normalizeMarkdownMarks(node: JSONContent, schema: Schema) {
  // Custom schemas may disallow combinations that are valid Markdown (for example link and code).
  if (node.marks && node.marks.length > 1) {
    const marks = node.marks.reduce<readonly Mark[]>((set, mark) => schema.markFromJSON(mark).addToSet(set), []);
    node.marks = marks.map((mark) => mark.toJSON());
  }
  for (const child of node.content ?? []) normalizeMarkdownMarks(child, schema);
}

function normalizeMarkdownImages(node: JSONContent, editor: Editor) {
  // Tiptap uses the block image node even for image tokens inside inline content.
  const inlineParent = node.type && editor.schema.nodes[node.type]?.inlineContent;
  for (const child of node.content ?? []) {
    if (inlineParent && child.type === 'image') child.type = 'inlineImage';
    normalizeMarkdownImages(child, editor);
  }
}
