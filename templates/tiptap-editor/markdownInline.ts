import type {JSONContent} from '@tiptap/core';
import {DOMSerializer, type Schema} from '@tiptap/pm/model';

import {needsAnchorAlias} from './documentHtml';

export function inlineHtmlSerializer(schema: Schema) {
  const base = DOMSerializer.fromSchema(schema);
  if (!base.marks.textStyle) return base;
  return new DOMSerializer(base.nodes, {
    ...base.marks,
    textStyle(mark, inline) {
      const spec = base.marks.textStyle(mark, inline);
      // DOMSerializer sets cssText, which converts the color picker's hex value to rgb().
      // Keep the schema's output for anything other than a plain hex color span.
      if (!Array.isArray(spec) || spec.length !== 3 || spec[0] !== 'span' || spec[2] !== 0) return spec;
      const style = spec[1]?.style;
      if (typeof style !== 'string' || !/^color: #[a-f\d]{6}$/i.test(style) || Object.keys(spec[1]).length !== 1) return spec;
      const span = document.createElement('span');
      span.setAttribute('style', style);
      return span;
    },
  });
}

const wordBefore = /[^\s\p{P}\p{S}]$/u;
const wordAfter = /^[^\s\p{P}\p{S}]/u;
const punctuationStart = /^[\p{P}\p{S}]/u;
const punctuationEnd = /[\p{P}\p{S}]$/u;

function needsInlineHtml(node: JSONContent, previous?: JSONContent, next?: JSONContent) {
  // A heading with an aliased id is emitted as HTML. Its link must use the same target.
  if (node.marks?.some(mark => mark.type === 'link' && needsAnchorAlias('href', mark.attrs?.href))) return true;
  if (node.type === 'inlineImage') return node.attrs?.width != null || node.attrs?.height != null;
  if (node.type !== 'text' || !node.marks?.length) return false;
  const {marks, text = ''} = node;
  const code = marks.some(({type}) => type === 'code');
  for (const {type, attrs} of marks) {
    if (type === 'superscript' || type === 'subscript' || type === 'textStyle') return true;
    if (type === 'highlight' && (attrs?.color || text.includes('='))) return true;
    if (type === 'code' || type === 'link') continue;
    // Code fences cannot protect a literal closing delimiter from every outer lexer.
    if (code && (type === 'underline' || type === 'highlight' || /[`~*]/.test(text))) return true;

    // Interior spaces of a continuous mark (e.g. **before [link](url) after**) are safe.
    const starts = !previous?.marks?.some((mark) => mark.type === type);
    const ends = !next?.marks?.some((mark) => mark.type === type);
    if ((starts && /^\s/.test(text)) || (ends && /\s$/.test(text))) return true;

    // Punctuation followed by a word cannot close **C++**의 or **(설정)**을.
    const nested = marks.some((mark) => mark.type !== type && mark.type !== 'bold' && mark.type !== 'italic');
    if (starts && wordBefore.test(previous?.text ?? '') && (nested || punctuationStart.test(text))) return true;
    if (ends && wordAfter.test(next?.text ?? '') && (nested || punctuationEnd.test(text))) return true;
  }
  return false;
}

function hasAmbiguousDelimiters(nodes: JSONContent[], start: number, end: number) {
  if (end - start < 3) return false;
  // Crossing marks have no single outer wrapper. Closing and reopening the
  // inner mark moves any spaces at the overlap outside its formatting.
  let outer = nodes[start].marks ?? [];
  let combinedEmphasis = false;
  for (let i = start; i < end; i++) {
    const marks = nodes[i].marks ?? [];
    outer = outer.filter(({type}) => marks.some((mark) => mark.type === type));
    if (!outer.length) return true;
    // Repeated bold + italic runs can render as ***a*b*c***.
    if (marks.some(({type}) => type === 'bold') && marks.some(({type}) => type === 'italic')) {
      if (combinedEmphasis) return true;
      combinedEmphasis = true;
    }
  }
  return false;
}

// Splitting a continuous mark at an HTML island would move its edge spaces outside.
export function inlineHtmlRanges(nodes: JSONContent[]) {
  const ranges = new Map<number, number>();
  for (let start = 0; start < nodes.length;) {
    let end = start + 1;
    let preserve = needsInlineHtml(nodes[start], nodes[start - 1], nodes[end]);
    while (end < nodes.length && nodes[end - 1].marks?.some(({type}) =>
      nodes[end].marks?.some((mark) => mark.type === type))) {
      preserve ||= needsInlineHtml(nodes[end], nodes[end - 1], nodes[end + 1]);
      end++;
    }
    if (preserve || hasAmbiguousDelimiters(nodes, start, end)) ranges.set(start, end);
    start = end;
  }
  return ranges;
}
