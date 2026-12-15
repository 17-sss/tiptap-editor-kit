import type {JSONContent} from '@tiptap/core';

const wordBefore = /[^\s\p{P}\p{S}]$/u;
const wordAfter = /^[^\s\p{P}\p{S}]/u;
const punctuationStart = /^[\p{P}\p{S}]/u;
const punctuationEnd = /[\p{P}\p{S}]$/u;

function needsInlineHtml(node: JSONContent, previous?: JSONContent, next?: JSONContent) {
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
    if (preserve) ranges.set(start, end);
    start = end;
  }
  return ranges;
}
