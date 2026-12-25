import {encodeHtmlEntities, type Editor, type JSONContent} from '@tiptap/core';
import {DOMSerializer, Fragment, Node as ProseMirrorNode, type Mark, type Schema} from '@tiptap/pm/model';
import {decodeHTMLStrict} from 'entities/decode';

import '@tiptap/markdown';

import {headingDomId, resolveHeadingLinks} from './documentHtml';
import {documentForExport} from './extensions/EditorTrailingNode';
import {isSafeHref} from './functions';
import {inlineHtmlRanges} from './markdownInline';

const markdownLink = /\[[^\]\r\n]+\][ \t]*(?:\(|\[)|^ {0,3}\[[^\]\r\n]+\]:|<(?:[a-z][a-z\d+.-]*:[^ <>]+|[^ <>@]+@[^ <>@]+)>/im;
const blockTextMarker = /^( {0,3})(#{1,6}(?=[ \t]|$)|[-+](?=[ \t]|$)|-{2,}(?=[ \t]*$)|=+(?=[ \t]*$)|\d{1,9}[.)](?=[ \t]|$)|:::(?=[\w \t]|$))/gm;
export const markdownInlineHtmlStart = '<samp data-tiptap-markdown-inline>';
export const markdownInlineHtmlEnd = '</samp>';
// Only compact blocks emitted by this editor use the whitespace-preserving HTML parser.
export const markdownBlockHtml = /^<(?:p|h[1-6]|pre|table|img) data-tiptap-markdown-block(?=[ >])[^\r\n]*>(?=\r?\n|$)/;
const preservedBlockLine = new RegExp(markdownBlockHtml.source, 'm');
const encodedWhitespace = /&#(?:9|32|160);/;
const markdownEntity = /&(?:[a-z][a-z\d]{1,31}|#\d{1,7}|#x[\da-f]{1,6});/i;
const markdownEntities = new RegExp(markdownEntity, 'gi');
const leadingMarkdownEntity = new RegExp(`^${markdownEntity.source}`, 'i');

export function decodeMarkdownEntities(text: string) {
  return text.replace(markdownEntities, (entity) => decodeHTMLStrict(entity));
}

export function tokenizeMarkdownEntity(source: string) {
  const match = leadingMarkdownEntity.exec(source);
  if (!match) return undefined;
  const [raw] = match;
  return {type: 'escape', raw, text: decodeHTMLStrict(raw)};
}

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

function renderCodeSpan(text: string) {
  let length = 1;
  for (const run of text.matchAll(/`+/g)) length = Math.max(length, run[0].length + 1);
  const fence = '`'.repeat(length);
  const pad = !/^ +$/.test(text) && /^[` ]|[` ]$/.test(text) ? ' ' : '';
  return `${fence}${pad}${text}${pad}${fence}`;
}

function needsHtmlBlock(node: JSONContent, parentType?: string, previous?: JSONContent, next?: JSONContent) {
  if (node.type === 'heading' && node.attrs?.id) return true;
  if (node.attrs?.textAlign) return true;
  // A run of blank paragraphs otherwise becomes literal NBSP text. Lists and
  // callouts can also discard a single blank paragraph between other blocks.
  if (node.type === 'paragraph' && !node.content?.length) {
    // A bare checkbox after a bullet can be parsed as literal "[x]" text.
    if (parentType === 'taskItem') return true;
    if (parentType === 'listItem' || parentType === 'callout') return Boolean(previous || next);
    if (parentType === 'details') return Boolean((previous && previous.type !== 'detailsSummary') || next);
    return previous?.type === 'paragraph' && !previous.content?.length;
  }
  // Indented Markdown blocks can expand tabs or trim whitespace-only lines inside a fence.
  if (node.type === 'codeBlock' && parentType !== 'doc') {
    return node.content?.some(child => /\t|^ +$/m.test(child.text ?? ''));
  }
  if (node.type === 'image') return node.attrs?.width != null || node.attrs?.height != null;
  if (node.type !== 'table') return false;
  // A pipe table has one header row and a single alignment for each column.
  const headers = node.content?.[0]?.content;
  return node.content?.some((row, index) =>
    row.content?.some((cell, column) =>
      cell.type !== (index === 0 ? 'tableHeader' : 'tableCell') ||
      cell.attrs?.align !== headers?.[column]?.attrs?.align ||
      cell.attrs?.colwidth || cell.attrs?.colspan > 1 || cell.attrs?.rowspan > 1 ||
      cell.content?.length !== 1 || cell.content[0].type !== 'paragraph' || cell.content[0].attrs?.textAlign,
    ),
  );
}

function includeMathText(element: HTMLElement) {
  for (const math of element.querySelectorAll<HTMLElement>('[data-type="inline-math"],[data-type="block-math"]')) {
    const latex = math.dataset.latex ?? '';
    math.textContent = math.dataset.type === 'inline-math' ? `\\(${latex}\\)` : `\\[${latex}\\]`;
  }
}

export function serializeMarkdownDocument(editor: Editor, input?: JSONContent | ProseMirrorNode) {
  if (!editor.markdown) throw new Error('Markdown is not enabled for this editor.');

  const sourceDoc = input instanceof ProseMirrorNode
    ? input
    : input
      ? editor.schema.nodeFromJSON(input)
      : editor.state.doc;
  const snapshot = documentForExport(sourceDoc);
  const doc: JSONContent = snapshot.toJSON();
  const headings = new Set<string>();
  snapshot.descendants(node => {
    if (node.type.name === 'heading' && node.attrs.id) headings.add(headingDomId(node.attrs.id));
    return !node.isTextblock;
  });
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
  const protectWhitespace = (spaces: string) => spaces.replace(/./gs, protect);
  const literalCode = (node?: JSONContent) => node?.type === 'text' && node.marks?.some(({type}) => type === 'code');
  const inlineAtom = (node?: JSONContent) => node?.type === 'inlineImage' || node?.type === 'inlineMath';
  let serializer: DOMSerializer | undefined;
  function inlineHtml(nodes: JSONContent[]): JSONContent {
    const element = document.createElement('samp');
    serializer ??= DOMSerializer.fromSchema(editor.schema);
    serializer.serializeFragment(
      Fragment.from(nodes.map((node) => editor.schema.nodeFromJSON(node))), {document}, element,
    );
    resolveHeadingLinks(element, headings);
    includeMathText(element);
    const html = element.innerHTML.replace(/[|\t\r\n]/g, (character) => `&#${character.charCodeAt(0)};`);
    return {type: 'text', text: reserve(markdownInlineHtmlStart + html + markdownInlineHtmlEnd)};
  }

  function escapeText(node: JSONContent, parentType?: string, previous?: JSONContent, next?: JSONContent, inTable = false): JSONContent {
    if (needsHtmlBlock(node, parentType, previous, next)) {
      serializer ??= DOMSerializer.fromSchema(editor.schema);
      const block = serializer.serializeNode(editor.schema.nodeFromJSON(node));
      if (block instanceof HTMLElement) {
        resolveHeadingLinks(block, headings);
        includeMathText(block);
        const html = block.outerHTML.replace(/^<\w+/, '$& data-tiptap-markdown-block')
          .replace(/[\t\r\n]/g, (character) => `&#${character.charCodeAt(0)};`);
        return {type: 'paragraph', content: [{type: 'text', text: reserve(html)}]};
      }
    }
    if (node.type === 'codeBlock' || node.marks?.some(({type}) => type === 'code')) return node;
    if (node.type === 'text' && node.text) {
      let text = node.text
        .replace(/[$[|\u00a0]/g, protect)
        .replace(/\r|\n[ \t]*\n(?:[ \t]*\n)*|^\n+|\n+$| {2}(?=\n)/g, protectWhitespace)
        .replace(/^[ \t]+/gm, (spaces, offset: number) =>
          offset > 0 || !previous || previous.type === 'hardBreak' ? protectWhitespace(spaces) : spaces)
        .replace(/==+/g, (match) => match.replace(/=/g, protect))
        .replace(blockTextMarker, (_match, indent: string, marker: string) => {
          if (/^\d/.test(marker)) return indent + marker.slice(0, -1) + protect(marker.slice(-1));
          return indent + protect(marker[0]) + marker.slice(1);
        });
      const linked = node.marks?.some(({type}) => type === 'link');
      // Escaping the final space protects the entire run from trimming.
      if (!next || linked || (node.marks?.length && inlineAtom(next))) text = text.replace(/[ \t]$/, protect);
      // Lists expand tabs and pipe tables fold whitespace.
      text = text.replace(inTable ? /[^\S ]| {2,}/g : /\t/g, protectWhitespace);
      text = text.replace(/<\/?details(?=\s|>|\/|$)/gi, (match) => protect('<') + match.slice(1));
      if (parentType === 'detailsSummary') {
        text = text.replace(/<\/summary(?=\s|>|$)/gi, (match) => protect('<') + match.slice(1));
      }
      if (parentType === 'heading') text = text.replace(/\n/g, protect).replace(/#+(?=[ \t]*$)/, (match) => protect('#') + match.slice(1));
      // Tiptap splits marks around inline atoms and moves edge spaces outside the mark.
      if (linked || (node.marks?.length && inlineAtom(previous))) text = text.replace(/^ +/, protectWhitespace);
      if (!linked) {
        text = text.replace(/\b(?:https?:\/\/|www\.)|@(?=[\w-]+\.[a-z\d])/gi, (match) => {
          if (match === '@') return protect('@');
          return match.replace(/[:.]/, protect);
        });
      }
      return {...node, text};
    }
    if (!node.content) return node;
    const isInTable = inTable || node.type === 'table';
    const content: JSONContent[] = [];
    const ranges = inlineHtmlRanges(node.content);
    for (let index = 0; index < node.content.length; index += 1) {
      const child = node.content[index];
      const endHtml = ranges.get(index);
      if (endHtml !== undefined) {
        content.push(inlineHtml(node.content.slice(index, endHtml)));
        index = endHtml - 1;
        continue;
      }
      if (literalCode(child)) {
        let end = index + 1;
        while (literalCode(node.content[end])) end += 1;
        const text = child.text ?? '';
        const marks = child.marks ?? [];
        const linked = marks.some(({type}) => type === 'link');
        const wrapCode = marks.length > 1 || /^\s|\s$/.test(text) || (isInTable && text.includes('  '));
        // Use HTML for code that the Markdown renderer cannot wrap unambiguously.
        if (end > index + 1 || /[\t\r\n]/.test(text) ||
            (linked && (marks.length > 2 || /[\[\]]/.test(text))) ||
            (isInTable && wrapCode && text.includes('|'))) {
          content.push(inlineHtml(node.content.slice(index, end)));
          index = end - 1;
          continue;
        }
        // Place the code fence inside other marks so ~~ and similar delimiters stay outside.
        if (wrapCode) {
          content.push({...child, text: reserve(renderCodeSpan(text)), marks: child.marks?.filter(({type}) => type !== 'code')});
          continue;
        }
      }
      const latex = child.attrs?.latex;
      if (child.type === 'inlineMath' && typeof latex === 'string' &&
          (/\\\)/.test(latex) || (child.marks?.some(({type}) => type === 'link') && /[\[\]|]/.test(latex)))) {
        content.push(inlineHtml([child]));
      } else {
        content.push(escapeText(child, node.type, node.content[index - 1], node.content[index + 1], isInTable));
      }
    }
    return {...node, content};
  }

  return editor.markdown.serialize(escapeText(doc)).replace(new RegExp(`${prefix}(\\d+)\uE001`, 'g'), (_, index) => literals[Number(index)]);
}

export function hasMarkdownFormatting(document: JSONContent, source: string) {
  // Exported blank blocks and encoded whitespace can occur without any marks.
  if (preservedBlockLine.test(source) || encodedWhitespace.test(source)) return true;
  const explicitLink = markdownLink.test(source);
  function hasFormatting(node: JSONContent): boolean {
    switch (node.type) {
      case 'text':
        return Boolean(node.marks?.some((mark) => mark.type !== 'link' || explicitLink));
      case 'doc':
      case 'paragraph':
        return Boolean(node.attrs?.textAlign || node.content?.some(hasFormatting));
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
  for (const mark of node.marks ?? []) {
    if (mark.type === 'highlight' && mark.attrs?.color === '') mark.attrs = {...mark.attrs, color: null};
  }
  // Custom schemas may disallow combinations that are valid Markdown (for example link and code).
  if (node.marks && node.marks.length > 1) {
    const marks = node.marks.reduce<readonly Mark[]>((set, mark) => schema.markFromJSON(mark).addToSet(set), []);
    node.marks = marks.map((mark) => mark.toJSON());
  }
  if ((node.type === 'blockquote' || node.type === 'callout') && !node.content?.length) {
    node.content = [{type: 'paragraph'}];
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
