import {Node} from '@tiptap/core';
import {closeHistory} from '@tiptap/pm/history';
import {Fragment, Slice, type ResolvedPos} from '@tiptap/pm/model';
import {Plugin, TextSelection, type EditorState, type Transaction} from '@tiptap/pm/state';
import {CellSelection} from '@tiptap/pm/tables';
import {ReplaceAroundStep} from '@tiptap/pm/transform';
import type {NodeView} from '@tiptap/pm/view';

import {DEFAULT_TIPTAP_LABELS, DEFAULT_TIPTAP_LOCALE} from '../labels';
import {markdownInlineHtmlEnd, markdownInlineHtmlStart} from '../markdown';

export const TIPTAP_DETAILS_NODE_NAME = 'details';
export const TIPTAP_DETAILS_SUMMARY_NODE_NAME = 'detailsSummary';

const DETAILS_CONTROL_SELECTOR = '[data-tiptap-details-control="true"]';
const DETAILS_CLOSE_HISTORY_AFTER_META = 'tiptapDetailsCloseHistoryAfter';
const summaryClosingSticky = /<\/summary\s*>/iy;
const summaryOpeningSticky = /\s*<summary\b[^>]*>/iy;
const detailsTagSticky = /<\/?details(?=\s|>|\/)[^>]*>/iy;

export interface DetailsControlLabels {
  defaultOpen: string;
  defaultClosed: string;
  unset: string;
  summaryPlaceholder: string;
}

interface DetailsViewSync {
  syncEditable: (editable: boolean) => void;
  syncLabels: (labels: DetailsControlLabels) => void;
}

export interface DetailsStorage {
  labels: DetailsControlLabels;
  views: Set<DetailsViewSync>;
  setLabels: (labels: DetailsControlLabels) => void;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    details: {
      setDetails: (attributes?: {open?: boolean}) => ReturnType;
      toggleDetails: () => ReturnType;
      unsetDetails: () => ReturnType;
      setDetailsOpen: (open: boolean) => ReturnType;
    };
  }

  interface Storage {
    details: DetailsStorage;
  }
}

function getDefaultDetailsLabels(): DetailsControlLabels {
  const details = DEFAULT_TIPTAP_LABELS[DEFAULT_TIPTAP_LOCALE].details;
  return {
    defaultOpen: details?.defaultOpen ?? '기본 펼침',
    defaultClosed: details?.defaultClosed ?? '기본 접힘',
    unset: details?.unset ?? '접기 해제',
    summaryPlaceholder: details?.summaryPlaceholder ?? '접기 제목을 입력하세요',
  };
}

function parseDetailsOpenAttribute(openingTag: string): boolean {
  if (/^<details\s*>$/i.test(openingTag)) return false;
  if (/^<details\s+open\s*>$/i.test(openingTag)) return true;

  if (typeof DOMParser !== 'undefined') {
    const parsed = new DOMParser().parseFromString(openingTag, 'text/html').querySelector('details');
    if (parsed) return parsed.hasAttribute('open');
  }

  const inner = openingTag.replace(/^<details\b/i, '').replace(/>$/, '');
  const attrPattern = /([^\s=/>]+)(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]*))?/g;
  for (const match of inner.matchAll(attrPattern)) {
    if (match[1]?.toLowerCase() === 'open') return true;
  }
  return false;
}

function isBlankLineBreakAt(source: string, pos: number): boolean {
  let cursor = pos;
  if (source[cursor] === '\r') cursor += 1;
  if (source[cursor] !== '\n') return false;
  cursor += 1;
  while (cursor < source.length && (source[cursor] === ' ' || source[cursor] === '\t')) {
    cursor += 1;
  }
  if (source[cursor] === '\r') cursor += 1;
  return source[cursor] === '\n';
}

function findInlineCodeEnd(source: string, startOffset: number): number {
  let tickCount = 1;
  while (startOffset + tickCount < source.length && source[startOffset + tickCount] === '`') {
    tickCount += 1;
  }
  let cursor = startOffset + tickCount;
  while (cursor < source.length) {
    if ((source[cursor] === '\n' || source[cursor] === '\r') && isBlankLineBreakAt(source, cursor)) {
      return startOffset + tickCount;
    }
    if (source[cursor] === '`') {
      let run = 1;
      while (cursor + run < source.length && source[cursor + run] === '`') run += 1;
      if (run === tickCount) return cursor + run;
      cursor += run;
      continue;
    }
    cursor += 1;
  }
  return startOffset + tickCount;
}

function findSummaryEnd(source: string, startOffset: number): {contentEnd: number; tagEnd: number} | null {
  let cursor = startOffset;
  while (cursor < source.length) {
    // Stop at blank lines in O(1) without scanning ahead through the rest of the document.
    if ((source[cursor] === '\n' || source[cursor] === '\r') && isBlankLineBreakAt(source, cursor)) {
      return null;
    }

    // Respect Markdown backslash escapes so `literal \`` does not open an inline code span.
    if (source[cursor] === '\\' && cursor + 1 < source.length) {
      cursor += 2;
      continue;
    }

    // Skip inline code spans so literal </summary> inside backticks does not close the summary.
    if (source[cursor] === '`') {
      cursor = findInlineCodeEnd(source, cursor);
      continue;
    }

    // Skip preserved inline HTML spans emitted by serializeMarkdownDocument.
    if (source.startsWith(markdownInlineHtmlStart, cursor)) {
      const closing = source.indexOf(markdownInlineHtmlEnd, cursor + markdownInlineHtmlStart.length);
      if (closing !== -1) {
        cursor = closing + markdownInlineHtmlEnd.length;
        continue;
      }
    }

    if (source[cursor] === '<') {
      summaryClosingSticky.lastIndex = cursor;
      const closingMatch = summaryClosingSticky.exec(source);
      if (closingMatch) {
        return {
          contentEnd: cursor,
          tagEnd: cursor + closingMatch[0].length,
        };
      }
    }

    cursor += 1;
  }

  return null;
}

function measureLeadingIndentAt(text: string, startIndex = 0): number {
  let width = 0;
  for (let index = startIndex; index < text.length; index += 1) {
    const ch = text[index];
    if (ch === ' ') width += 1;
    else if (ch === '\t') width += 4 - (width % 4);
    else break;
  }
  return width;
}

const quotePrefixStickyPattern = /[ \t]{0,3}>[ \t]?/y;

function parseQuotePrefix(line: string, maxDepth = Infinity): {quoteDepth: number; rest: string; restOffset: number} {
  let cursor = 0;
  let quoteDepth = 0;
  while (cursor < line.length && quoteDepth < maxDepth) {
    quotePrefixStickyPattern.lastIndex = cursor;
    const match = quotePrefixStickyPattern.exec(line);
    if (!match) break;
    quoteDepth += 1;
    cursor += match[0].length;
  }
  return {quoteDepth, rest: line.slice(cursor), restOffset: cursor};
}

function measureTextWidth(text: string, startColumn = 0): number {
  let width = startColumn;
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] === '\t') {
      width += 4 - (width % 4);
    } else {
      width += 1;
    }
  }
  return width;
}

function stripLeadingIndent(text: string, columns: number, startColumn = 0): string {
  if (columns <= 0) return text;
  let width = startColumn;
  let index = 0;
  while (index < text.length && width - startColumn < columns) {
    const ch = text[index];
    if (ch === ' ') {
      width += 1;
      index += 1;
    } else if (ch === '\t') {
      const nextWidth = width + (4 - (width % 4));
      if (nextWidth - startColumn > columns) {
        return ' '.repeat(nextWidth - startColumn - columns) + text.slice(index + 1);
      }
      width = nextWidth;
      index += 1;
    } else {
      break;
    }
  }
  return text.slice(index);
}

const listItemStickyPattern = /([ \t]{0,3}(?:[-+*]|\d{1,9}[.)]))(?:([ \t]+)|$)/y;

function parseListItemAt(
  text: string,
  pos: number,
  baseColumn: number,
): {contentIndent: number; nextPos: number; isIndentedCode: boolean} | null {
  // Sticky prefix match avoids both `(.*)$` backtracking on U+2028/U+2029 and O(n^2) repeated slicing.
  listItemStickyPattern.lastIndex = pos;
  const match = listItemStickyPattern.exec(text);
  if (!match) return null;
  const [prefix, marker, spaces = ''] = match;
  const nextPos = pos + prefix.length;
  const markerEnd = measureTextWidth(marker, baseColumn);
  if (nextPos >= text.length) {
    return {
      contentIndent: markerEnd + 1,
      nextPos,
      isIndentedCode: false,
    };
  }
  const contentStart = measureTextWidth(spaces, markerEnd);
  const spacesWidth = contentStart - markerEnd;
  if (spacesWidth >= 5) {
    return {
      contentIndent: markerEnd + 1,
      nextPos,
      isIndentedCode: true,
    };
  }
  return {
    contentIndent: contentStart,
    nextPos,
    isIndentedCode: false,
  };
}

function parseFenceOpening(rest: string): {markerChar: string; markerLen: number} | null {
  const stripped = rest.replace(/^[ \t]{0,3}/, '');
  const match = /^(`{3,}(?!`)|~{3,})/.exec(stripped);
  if (!match) return null;
  const marker = match[1];
  const info = stripped.slice(marker.length);
  if (marker[0] === '`' && info.includes('`')) return null;
  return {markerChar: marker[0], markerLen: marker.length};
}

function isFenceClosing(rest: string, markerChar: string, markerLen: number): boolean {
  if (measureLeadingIndentAt(rest, 0) > 3) return false;
  const stripped = rest.replace(/^[ \t]*/, '');
  let run = 0;
  while (stripped[run] === markerChar) run += 1;
  return run >= markerLen && /^[ \t]*$/.test(stripped.slice(run));
}

function consumeFenceContext(
  line: string,
  outerQuoteDepth: number,
  listIndent: number,
  innerQuoteDepth: number,
): {matched: boolean; content: string} {
  let content = line;
  if (outerQuoteDepth > 0) {
    const outer = parseQuotePrefix(content, outerQuoteDepth);
    if (outer.quoteDepth < outerQuoteDepth) {
      return {matched: false, content: ''};
    }
    content = outer.rest;
  }
  if (listIndent > 0 && measureLeadingIndentAt(content, 0) >= listIndent) {
    content = stripLeadingIndent(content, listIndent, 0);
  }
  if (innerQuoteDepth > 0) {
    const inner = parseQuotePrefix(content, innerQuoteDepth);
    if (inner.quoteDepth < innerQuoteDepth) {
      return {matched: false, content: ''};
    }
    content = inner.rest;
  }
  return {matched: true, content};
}

const blockHtmlTagPattern =
  /^[ \t]{0,3}(?:<!--|<\?|<!\[CDATA\[|<![A-Za-z]|<\/?(?:address|article|aside|base|basefont|blockquote|body|callout|caption|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|emphasize-box|fieldset|figcaption|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe|legend|li|link|main|menu|menuitem|nav|noframes|ol|optgroup|option|p|param|pre|script|search|section|style|summary|table|tbody|td|tfoot|th|thead|textarea|title|tr|track|ul)(?=\s|>|\/|$))/i;

interface ThematicBreakSuffix {
  runStart: number;
  thirdFromEnd: number;
}

function scanThematicBreakSuffix(text: string): ThematicBreakSuffix | null {
  let index = text.length - 1;
  while (index >= 0 && (text[index] === ' ' || text[index] === '\t')) {
    index -= 1;
  }
  if (index < 0) return null;
  const marker = text[index];
  if (marker !== '*' && marker !== '-' && marker !== '_') return null;
  let count = 0;
  let thirdFromEnd = -1;
  while (index >= 0) {
    const ch = text[index];
    if (ch === marker) {
      count += 1;
      if (count === 3) thirdFromEnd = index;
    } else if (ch !== ' ' && ch !== '\t') {
      break;
    }
    index -= 1;
  }
  if (count < 3) return null;
  return {runStart: index + 1, thirdFromEnd};
}

function isThematicBreakAt(text: string, pos: number, suffix: ThematicBreakSuffix | null): boolean {
  if (!suffix || pos < suffix.runStart || pos > suffix.thirdFromEnd) return false;
  return measureLeadingIndentAt(text, pos) <= 3;
}

function isThematicBreakLine(rest: string): boolean {
  return isThematicBreakAt(rest, 0, scanThematicBreakSuffix(rest));
}

function isSetextUnderline(rest: string): boolean {
  return /^[ \t]{0,3}(?:=+|-+)[ \t]*$/.test(rest);
}

function isNonParagraphBlockLine(rest: string, prevWasParagraph: boolean): boolean {
  // ATX headings, Setext heading underlines, thematic breaks, and CommonMark HTML block lines
  // (excluding inline HTML like <em>...</em>) end any prior paragraph so an indented code block
  // on the next line is valid CommonMark.
  return (
    /^[ \t]{0,3}#{1,6}(?:[ \t]|$)/.test(rest) ||
    isThematicBreakLine(rest) ||
    (prevWasParagraph && isSetextUnderline(rest)) ||
    blockHtmlTagPattern.test(rest)
  );
}

function findDetailsClosingTag(source: string, startOffset: number): {end: number; rawEnd: number} | null {
  let depth = 1;
  let fence: {
    markerChar: string;
    markerLen: number;
    outerQuoteDepth: number;
    listIndent: number;
    innerQuoteDepth: number;
  } | null = null;
  let prevWasParagraph = false;
  let prevQuoteDepth = 0;
  let indentedCodeQuoteDepth: number | null = null;
  const listStack: Array<{quoteDepth: number; contentIndent: number}> = [];
  let offset = startOffset;

  // Single-pass linear scan that stops immediately at the matching </details>,
  // handling nested disclosures, nested summary inline code, fenced and indented code blocks
  // (including inside blockquotes and nested lists), backslash escapes, and inline code spans in O(block length).
  while (offset < source.length) {
    const newlineIndex = source.indexOf('\n', offset);
    const lineEnd = newlineIndex === -1 ? source.length : newlineIndex;
    const nextOffset = newlineIndex === -1 ? source.length : newlineIndex + 1;
    const rawLine = source.slice(offset, lineEnd);
    const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;

    if (fence) {
      const fenceCheck = consumeFenceContext(line, fence.outerQuoteDepth, fence.listIndent, fence.innerQuoteDepth);
      if (!fenceCheck.matched) {
        fence = null;
      } else if (isFenceClosing(fenceCheck.content, fence.markerChar, fence.markerLen)) {
        fence = null;
        prevWasParagraph = false;
        offset = nextOffset;
        continue;
      } else {
        offset = nextOffset;
        continue;
      }
    }

    const {quoteDepth, rest} = parseQuotePrefix(line);
    const isBlankLine = /^[ \t]*$/.test(rest);

    if (quoteDepth !== prevQuoteDepth) {
      prevWasParagraph = false;
      if (quoteDepth < prevQuoteDepth) indentedCodeQuoteDepth = null;
      prevQuoteDepth = quoteDepth;
    }

    if (isBlankLine) {
      prevWasParagraph = false;
      offset = nextOffset;
      continue;
    }

    while (listStack.length > 0 && listStack[listStack.length - 1].quoteDepth > quoteDepth) {
      listStack.pop();
    }

    const indentWidth = measureLeadingIndentAt(rest, 0);
    const activeList =
      listStack.length > 0 && listStack[listStack.length - 1].quoteDepth === quoteDepth
        ? listStack[listStack.length - 1]
        : null;
    const codeThreshold = activeList ? activeList.contentIndent + 4 : 4;

    // CommonMark indented code blocks can start anywhere except interrupting an active paragraph.
    if (indentWidth >= codeThreshold && (!prevWasParagraph || indentedCodeQuoteDepth === quoteDepth)) {
      indentedCodeQuoteDepth = quoteDepth;
      prevWasParagraph = false;
      offset = nextOffset;
      continue;
    }

    indentedCodeQuoteDepth = null;
    while (
      listStack.length > 0 &&
      listStack[listStack.length - 1].quoteDepth === quoteDepth &&
      indentWidth < listStack[listStack.length - 1].contentIndent
    ) {
      listStack.pop();
    }

    let baseIndent =
      listStack.length > 0 && listStack[listStack.length - 1].quoteDepth === quoteDepth
        ? listStack[listStack.length - 1].contentIndent
        : 0;
    const baseRest = stripLeadingIndent(rest, baseIndent, 0);
    const thematicBreakSuffix = scanThematicBreakSuffix(baseRest);
    let contentPos = 0;
    let contentPrevWasParagraph: boolean = prevWasParagraph;
    let enteredIndentedCode = false;

    while (contentPos < baseRest.length) {
      if (isThematicBreakAt(baseRest, contentPos, thematicBreakSuffix)) break;
      if (contentPrevWasParagraph && isSetextUnderline(contentPos === 0 ? baseRest : baseRest.slice(contentPos))) break;
      const listItem = parseListItemAt(baseRest, contentPos, baseIndent);
      if (!listItem) break;
      baseIndent = listItem.contentIndent;
      listStack.push({quoteDepth, contentIndent: baseIndent});
      contentPos = listItem.nextPos;
      if (listItem.isIndentedCode) {
        enteredIndentedCode = true;
        break;
      }
      contentPrevWasParagraph = false;
    }

    if (enteredIndentedCode) {
      indentedCodeQuoteDepth = quoteDepth;
      prevWasParagraph = false;
      offset = nextOffset;
      continue;
    }

    let contentRest = contentPos === 0 ? baseRest : baseRest.slice(contentPos);
    const nestedQuote = parseQuotePrefix(contentRest);
    if (nestedQuote.quoteDepth > 0) {
      contentRest = nestedQuote.rest;
      contentPrevWasParagraph = false;
      if (measureLeadingIndentAt(contentRest, 0) >= 4) {
        prevWasParagraph = false;
        offset = nextOffset;
        continue;
      }
    }

    const openedFence = parseFenceOpening(contentRest);
    if (openedFence) {
      fence = {
        ...openedFence,
        outerQuoteDepth: quoteDepth,
        listIndent: baseIndent,
        innerQuoteDepth: nestedQuote.quoteDepth,
      };
      prevWasParagraph = false;
      offset = nextOffset;
      continue;
    }

    prevWasParagraph =
      contentRest.length > 0 && !isNonParagraphBlockLine(contentRest, contentPrevWasParagraph);
    let cursor = offset;
    while (cursor < lineEnd) {
      if (source[cursor] === '\\' && cursor + 1 < lineEnd) {
        cursor += 2;
        continue;
      }

      if (source[cursor] === '`') {
        const codeEnd = findInlineCodeEnd(source, cursor);
        cursor = codeEnd;
        if (cursor >= lineEnd) break;
        continue;
      }

      if (source.startsWith(markdownInlineHtmlStart, cursor)) {
        const closing = source.indexOf(markdownInlineHtmlEnd, cursor + markdownInlineHtmlStart.length);
        if (closing !== -1) {
          cursor = closing + markdownInlineHtmlEnd.length;
          if (cursor >= lineEnd) break;
          continue;
        }
      }

      if (source[cursor] === '<') {
        detailsTagSticky.lastIndex = cursor;
        const tagMatch = detailsTagSticky.exec(source);
        if (tagMatch && cursor + tagMatch[0].length <= lineEnd) {
          const tag = tagMatch[0];
          const isClosing = tag[1] === '/';
          const isSelfClosing = !isClosing && /\/\s*>$/.test(tag);
          if (!isSelfClosing) {
            depth += isClosing ? -1 : 1;
            if (depth === 0) {
              return {end: cursor, rawEnd: cursor + tag.length};
            }
            if (!isClosing) {
              // Skip any immediately following <summary>...</summary> of a nested disclosure
              // so inline code like `</details>` inside the nested summary cannot close outer blocks.
              const afterOpen = cursor + tag.length;
              summaryOpeningSticky.lastIndex = afterOpen;
              const summaryOpen = summaryOpeningSticky.exec(source);
              if (summaryOpen) {
                const nestedSummaryEnd = findSummaryEnd(source, afterOpen + summaryOpen[0].length);
                if (nestedSummaryEnd) {
                  cursor = nestedSummaryEnd.tagEnd;
                  if (cursor >= lineEnd) break;
                  continue;
                }
              }
            }
          }
          cursor += tag.length;
          continue;
        }
      }

      cursor += 1;
    }

    offset = Math.max(nextOffset, cursor);
  }

  return null;
}

function findEnclosingDetailsDepth($pos: ResolvedPos) {
  for (let depth = $pos.depth; depth > 0; depth -= 1) {
    if ($pos.node(depth).type.name === TIPTAP_DETAILS_NODE_NAME) return depth;
  }
  return -1;
}

function unwrapDetailsInTransaction(
  state: EditorState,
  tr: Transaction,
  dispatch: ((tr: Transaction) => void) | undefined,
  depth: number,
) {
  const {$from} = tr.selection;
  const detailsNode = $from.node(depth);
  const detailsPos = $from.before(depth);
  const detailsEnd = $from.after(depth);
  const paragraphType = state.schema.nodes.paragraph;
  if (!paragraphType || detailsNode.childCount < 2) return false;

  const summary = detailsNode.child(0);
  const bodyStart = detailsPos + 1 + summary.nodeSize;
  const bodyEnd = detailsEnd - 1;
  if (bodyStart > bodyEnd) return false;

  if (!dispatch) return true;

  closeHistory(tr).setMeta(DETAILS_CLOSE_HISTORY_AFTER_META, true);

  // Use ReplaceAroundStep so existing body blocks (including blank paragraphs,
  // alignment attributes, and active image upload positions) remain mapped rather
  // than deleted and recreated.
  if (summary.content.size > 0) {
    const summaryParagraph = paragraphType.create(null, summary.content);
    const slice = new Slice(Fragment.from(summaryParagraph), 0, 0);
    tr.step(
      new ReplaceAroundStep(
        detailsPos,
        detailsEnd,
        bodyStart,
        bodyEnd,
        slice,
        summaryParagraph.nodeSize,
        false,
      ),
    );
  } else {
    tr.step(
      new ReplaceAroundStep(
        detailsPos,
        detailsEnd,
        bodyStart,
        bodyEnd,
        Slice.empty,
        0,
        false,
      ),
    );
  }

  const selectionPos = Math.min(detailsPos + 1, tr.doc.content.size);
  tr.setSelection(TextSelection.near(tr.doc.resolve(selectionPos))).scrollIntoView();
  return true;
}

export const DetailsSummary = Node.create({
  name: TIPTAP_DETAILS_SUMMARY_NODE_NAME,
  priority: 1000,
  content: 'inline*',
  defining: true,

  parseHTML() {
    return [{tag: 'summary'}];
  },

  renderHTML() {
    return ['summary', 0];
  },

  renderMarkdown(node, helpers) {
    return `<summary>${helpers.renderChildren(node.content ?? [])}</summary>`;
  },

  addKeyboardShortcuts() {
    return {
      Enter: () => {
        const {state, view} = this.editor;
        const {selection} = state;
        const {$from} = selection;
        if ($from.parent.type.name !== TIPTAP_DETAILS_SUMMARY_NODE_NAME) return false;

        const detailsDepth = findEnclosingDetailsDepth($from);
        if (detailsDepth < 0) return false;

        const summaryPos = $from.before();
        const summaryEnd = $from.after();
        const detailsNode = $from.node(detailsDepth);
        const paragraphType = state.schema.nodes.paragraph;
        if (!paragraphType) return false;

        const tr = closeHistory(state.tr).setMeta(DETAILS_CLOSE_HISTORY_AFTER_META, true);
        if (!selection.empty) {
          tr.deleteSelection();
        }
        const mappedCursor = tr.selection.from;
        const mappedSummaryEnd = tr.mapping.map(summaryEnd);
        const mappedSummaryContentEnd = mappedSummaryEnd - 1;
        const trailingContent = tr.doc.slice(mappedCursor, mappedSummaryContentEnd).content;

        if (trailingContent.size > 0) {
          tr.delete(mappedCursor, mappedSummaryContentEnd);
          const insertPos = tr.mapping.map(summaryEnd);
          const nextParagraph = paragraphType.create(null, trailingContent);
          const firstBodyAfter = detailsNode.childCount > 1 ? detailsNode.child(1) : null;
          if (
            detailsNode.childCount === 2 &&
            firstBodyAfter?.type === paragraphType &&
            firstBodyAfter.content.size === 0 &&
            !firstBodyAfter.attrs?.textAlign
          ) {
            tr.replaceWith(insertPos, insertPos + firstBodyAfter.nodeSize, nextParagraph);
          } else {
            tr.insert(insertPos, nextParagraph);
          }
          tr.setSelection(TextSelection.create(tr.doc, insertPos + 1)).scrollIntoView();
          view.dispatch(tr);
          return true;
        }

        const firstBody = detailsNode.childCount > 1 ? detailsNode.child(1) : null;
        if (firstBody?.type === paragraphType) {
          const targetPos = Math.min(mappedSummaryEnd + 1, tr.doc.content.size);
          tr.setSelection(TextSelection.near(tr.doc.resolve(targetPos))).scrollIntoView();
          view.dispatch(tr);
          return true;
        }

        const insertPos = tr.mapping.map(summaryPos) + tr.doc.nodeAt(tr.mapping.map(summaryPos))!.nodeSize;
        tr.insert(insertPos, paragraphType.create());
        tr.setSelection(TextSelection.create(tr.doc, insertPos + 1)).scrollIntoView();
        view.dispatch(tr);
        return true;
      },

      Backspace: () => {
        const {state} = this.editor;
        const {selection} = state;
        if (!selection.empty) return false;

        const {$from} = selection;
        if ($from.parent.type.name !== TIPTAP_DETAILS_SUMMARY_NODE_NAME || $from.parentOffset !== 0) {
          return false;
        }

        const detailsDepth = findEnclosingDetailsDepth($from);
        if (detailsDepth < 0) return false;

        return this.editor.commands.unsetDetails();
      },
    };
  },
});

export const Details = Node.create({
  name: TIPTAP_DETAILS_NODE_NAME,
  priority: 1000,
  group: 'block',
  content: `${TIPTAP_DETAILS_SUMMARY_NODE_NAME} block+`,
  defining: true,

  addStorage(): DetailsStorage {
    return {
      labels: getDefaultDetailsLabels(),
      views: new Set<DetailsViewSync>(),
      setLabels(labels: DetailsControlLabels) {
        this.labels = labels;
        for (const view of this.views) view.syncLabels(labels);
      },
    };
  },

  addAttributes() {
    return {
      open: {
        default: false,
        parseHTML: (element) => element.hasAttribute('open'),
        renderHTML: ({open}) => (open ? {open: ''} : {}),
      },
    };
  },

  parseHTML() {
    return [{tag: 'details'}];
  },

  renderHTML({HTMLAttributes}) {
    return ['details', HTMLAttributes, 0];
  },

  addCommands() {
    return {
      setDetails:
        (attributes) =>
        ({state, tr, dispatch}) => {
          const detailsType = state.schema.nodes[TIPTAP_DETAILS_NODE_NAME];
          const summaryType = state.schema.nodes[TIPTAP_DETAILS_SUMMARY_NODE_NAME];
          const paragraphType = state.schema.nodes.paragraph;
          if (!detailsType || !summaryType || !paragraphType) return false;
          if (tr.selection instanceof CellSelection) return false;

          const {$from, $to} = tr.selection;
          if ($from.parent.type.spec.code) return false;

          const range = $from.blockRange($to);
          if (!range) return false;

          // Avoid nesting a details block via toolbar when already at the summary itself.
          const summaryOnly = $from.parent.type === summaryType && $from.sameParent($to);
          if (summaryOnly) return false;

          if (!range.parent.canReplaceWith(range.startIndex, range.endIndex, detailsType)) {
            return false;
          }

          if (!dispatch) return true;

          // Wrap existing blocks with ReplaceAroundStep so block attributes (like textAlign)
          // and tracked image upload positions are preserved instead of deleted across.
          const summary = summaryType.create();
          const wrapper = detailsType.create({open: Boolean(attributes?.open)}, summary);
          const slice = new Slice(Fragment.from(wrapper), 0, 0);
          const insertOffset = 1 + summary.nodeSize;

          closeHistory(tr).setMeta(DETAILS_CLOSE_HISTORY_AFTER_META, true);
          tr.step(
            new ReplaceAroundStep(
              range.start,
              range.end,
              range.start,
              range.end,
              slice,
              insertOffset,
              false,
            ),
          );
          // Place caret inside the summary so the author can type a title immediately.
          tr.setSelection(TextSelection.create(tr.doc, range.start + 2)).scrollIntoView();
          return true;
        },

      unsetDetails:
        () =>
        ({state, tr, dispatch}) => {
          const detailsDepth = findEnclosingDetailsDepth(tr.selection.$from);
          if (detailsDepth < 0) return false;
          return unwrapDetailsInTransaction(state, tr, dispatch, detailsDepth);
        },

      toggleDetails:
        () =>
        ({tr, commands}) => {
          const detailsDepth = findEnclosingDetailsDepth(tr.selection.$from);
          if (detailsDepth >= 0) return commands.unsetDetails();
          return commands.setDetails();
        },

      setDetailsOpen:
        (open: boolean) =>
        ({tr, dispatch}) => {
          const detailsDepth = findEnclosingDetailsDepth(tr.selection.$from);
          if (detailsDepth < 0) return false;
          const pos = tr.selection.$from.before(detailsDepth);
          if (dispatch) {
            closeHistory(tr)
              .setNodeAttribute(pos, 'open', Boolean(open))
              .setMeta(DETAILS_CLOSE_HISTORY_AFTER_META, true);
          }
          return true;
        },
    };
  },

  addKeyboardShortcuts() {
    return {
      Backspace: () => {
        const {state, view} = this.editor;
        const {selection} = state;
        if (!selection.empty) return false;

        const {$from} = selection;
        if ($from.parentOffset !== 0) return false;

        const detailsDepth = findEnclosingDetailsDepth($from);
        if (detailsDepth < 0) return false;

        const blockDepth = detailsDepth + 1;
        if ($from.depth !== blockDepth) return false;

        const detailsNode = $from.node(detailsDepth);
        const childIndex = $from.index(detailsDepth);
        if (childIndex !== 1) return false;

        const firstBody = detailsNode.child(1);
        const paragraphType = state.schema.nodes.paragraph;
        if (firstBody.type !== paragraphType) return false;

        const summaryPos = $from.start(detailsDepth);
        const summaryEndPos = summaryPos + detailsNode.child(0).nodeSize - 1;
        const bodyPos = $from.before(blockDepth);
        const bodyEnd = $from.after(blockDepth);
        const tr = state.tr;

        if (firstBody.content.size === 0) {
          if (detailsNode.childCount > 2) {
            tr.delete(bodyPos, bodyEnd);
          }
          tr.setSelection(TextSelection.create(tr.doc, summaryEndPos)).scrollIntoView();
          view.dispatch(tr);
          return true;
        }

        // Move inline text from the first body paragraph into the summary while preserving block+ schema.
        tr.insert(summaryEndPos, firstBody.content);
        const mappedBodyPos = tr.mapping.map(bodyPos);
        const mappedBodyEnd = tr.mapping.map(bodyEnd);
        if (detailsNode.childCount > 2) {
          tr.delete(mappedBodyPos, mappedBodyEnd);
        } else {
          tr.replaceWith(mappedBodyPos, mappedBodyEnd, paragraphType.create());
        }
        tr.setSelection(TextSelection.create(tr.doc, summaryEndPos)).scrollIntoView();
        view.dispatch(tr);
        return true;
      },

      Enter: () => {
        const {state, view} = this.editor;
        const {selection} = state;
        if (!selection.empty) return false;

        const {$from} = selection;
        const detailsDepth = findEnclosingDetailsDepth($from);
        if (detailsDepth < 0) return false;

        const blockDepth = detailsDepth + 1;
        if ($from.depth !== blockDepth) return false;

        const detailsNode = $from.node(detailsDepth);
        const childIndex = $from.index(detailsDepth);
        const paragraphType = state.schema.nodes.paragraph;
        const currentBlock = $from.parent;

        // Pressing Enter on an empty trailing paragraph (when at least one earlier body block exists) exits the details block.
        if (
          childIndex > 1 &&
          childIndex === detailsNode.childCount - 1 &&
          currentBlock.type === paragraphType &&
          currentBlock.content.size === 0
        ) {
          const blockPos = $from.before(blockDepth);
          const blockEnd = $from.after(blockDepth);
          const detailsEnd = $from.after(detailsDepth);
          const tr = state.tr.delete(blockPos, blockEnd);
          const insertPos = tr.mapping.map(detailsEnd);
          tr.insert(insertPos, paragraphType.create());
          tr.setSelection(TextSelection.create(tr.doc, insertPos + 1)).scrollIntoView();
          view.dispatch(tr);
          return true;
        }

        return false;
      },
    };
  },

  addProseMirrorPlugins() {
    const storage = this.storage;
    return [
      new Plugin({
        appendTransaction(transactions, _oldState, newState) {
          if (transactions.some((tr) => tr.getMeta(DETAILS_CLOSE_HISTORY_AFTER_META))) {
            return closeHistory(newState.tr);
          }
          return null;
        },
        view(editorView) {
          let lastEditable = editorView.editable;
          return {
            update(view) {
              if (view.editable === lastEditable) return;
              lastEditable = view.editable;
              for (const nodeView of storage.views) {
                nodeView.syncEditable(view.editable);
              }
            },
          };
        },
      }),
    ];
  },

  addNodeView() {
    const storage = this.storage;

    return ({node, editor, getPos}): NodeView => {
      let currentNode = node;
      let isEditable = editor.isEditable;

      const wrapper = document.createElement('div');
      wrapper.className = 'tiptap-editor-details';
      wrapper.dataset.tiptapCustomNode = TIPTAP_DETAILS_NODE_NAME;

      const controls = document.createElement('div');
      controls.className = 'tiptap-editor-details-controls';
      controls.contentEditable = 'false';
      controls.dataset.tiptapDetailsControl = 'true';

      const openToggleButton = document.createElement('button');
      openToggleButton.type = 'button';
      openToggleButton.className = 'tiptap-editor-details-open-toggle';
      openToggleButton.dataset.tiptapDetailsControl = 'true';

      const unsetButton = document.createElement('button');
      unsetButton.type = 'button';
      unsetButton.className = 'tiptap-editor-details-unset-button';
      unsetButton.dataset.tiptapDetailsControl = 'true';

      controls.append(openToggleButton, unsetButton);

      const details = document.createElement('details');
      details.className = 'tiptap-editor-details-disclosure';

      wrapper.append(controls, details);

      const updateLabels = (labels: DetailsControlLabels) => {
        const isDefaultOpen = Boolean(currentNode.attrs.open);
        const stateLabel = isDefaultOpen ? labels.defaultOpen : labels.defaultClosed;
        openToggleButton.textContent = stateLabel;
        openToggleButton.setAttribute('aria-pressed', String(isDefaultOpen));
        openToggleButton.setAttribute('title', stateLabel);
        unsetButton.textContent = labels.unset;
        unsetButton.setAttribute('title', labels.unset);
        details.style.setProperty(
          '--tiptap-details-summary-placeholder',
          JSON.stringify(labels.summaryPlaceholder),
        );
      };

      const syncDomState = (editable: boolean) => {
        isEditable = editable;
        const isDefaultOpen = Boolean(currentNode.attrs.open);
        wrapper.dataset.defaultOpen = isDefaultOpen ? 'true' : 'false';
        controls.hidden = !editable;
        // Keep editable disclosures open so body content is never trapped behind a collapsed state.
        details.open = editable ? true : isDefaultOpen;
        updateLabels(storage.labels);
      };

      const handleControlMouseDown = (event: MouseEvent) => {
        event.preventDefault();
        event.stopPropagation();
      };

      const handleOpenToggleClick = (event: MouseEvent) => {
        event.preventDefault();
        event.stopPropagation();
        if (!isEditable || !editor.isEditable || typeof getPos !== 'function') return;
        const pos = getPos();
        if (typeof pos !== 'number') return;
        const nextOpen = !currentNode.attrs.open;
        editor.view.dispatch(
          closeHistory(editor.state.tr)
            .setNodeAttribute(pos, 'open', nextOpen)
            .setMeta(DETAILS_CLOSE_HISTORY_AFTER_META, true),
        );
      };

      const handleUnsetClick = (event: MouseEvent) => {
        event.preventDefault();
        event.stopPropagation();
        if (!isEditable || !editor.isEditable || typeof getPos !== 'function') return;
        const pos = getPos();
        if (typeof pos !== 'number') return;
        const targetPos = Math.min(pos + 2, editor.state.doc.content.size);
        editor.chain().focus().setTextSelection(targetPos).unsetDetails().run();
      };

      const handleDetailsClick = (event: MouseEvent) => {
        if (!isEditable) return;
        const target = event.target;
        if (!(target instanceof Element)) return;
        // Let nested links inside summary work normally, but prevent collapsing while editing.
        if (target.closest('a')) return;
        const summary = target.closest('summary');
        if (summary && summary.parentElement === details) {
          event.preventDefault();
        }
      };

      const handleDetailsToggle = () => {
        if (isEditable && !details.open) {
          details.open = true;
        }
      };

      openToggleButton.addEventListener('mousedown', handleControlMouseDown);
      openToggleButton.addEventListener('click', handleOpenToggleClick);
      unsetButton.addEventListener('mousedown', handleControlMouseDown);
      unsetButton.addEventListener('click', handleUnsetClick);
      details.addEventListener('click', handleDetailsClick);
      details.addEventListener('toggle', handleDetailsToggle);

      const syncEntry: DetailsViewSync = {
        syncEditable: (nextEditable) => {
          syncDomState(nextEditable);
        },
        syncLabels: (labels) => {
          updateLabels(labels);
        },
      };
      storage.views.add(syncEntry);
      syncDomState(editor.isEditable);

      return {
        dom: wrapper,
        contentDOM: details,
        update(updatedNode) {
          if (updatedNode.type !== currentNode.type) return false;
          const openChanged = Boolean(updatedNode.attrs.open) !== Boolean(currentNode.attrs.open);
          currentNode = updatedNode;
          wrapper.dataset.defaultOpen = currentNode.attrs.open ? 'true' : 'false';
          if (isEditable) {
            details.open = true;
          } else if (openChanged) {
            details.open = Boolean(currentNode.attrs.open);
          }
          updateLabels(storage.labels);
          return true;
        },
        stopEvent(event) {
          const target = event.target;
          return target instanceof HTMLElement && Boolean(target.closest(DETAILS_CONTROL_SELECTOR));
        },
        ignoreMutation(mutation) {
          if (mutation.target instanceof HTMLElement && mutation.target.closest(DETAILS_CONTROL_SELECTOR)) {
            return true;
          }
          return (
            mutation.type === 'attributes' &&
            mutation.target === details &&
            (mutation.attributeName === 'open' || mutation.attributeName === 'style')
          );
        },
        destroy() {
          storage.views.delete(syncEntry);
          openToggleButton.removeEventListener('mousedown', handleControlMouseDown);
          openToggleButton.removeEventListener('click', handleOpenToggleClick);
          unsetButton.removeEventListener('mousedown', handleControlMouseDown);
          unsetButton.removeEventListener('click', handleUnsetClick);
          details.removeEventListener('click', handleDetailsClick);
          details.removeEventListener('toggle', handleDetailsToggle);
        },
      };
    };
  },

  markdownTokenizer: {
    name: TIPTAP_DETAILS_NODE_NAME,
    level: 'block',
    start(source) {
      const boundary = /\n {0,3}<details(?=[\s>])/i.exec(source);
      return boundary ? boundary.index + 1 : -1;
    },
    tokenize(source, _tokens, lexer) {
      const opening = /^ {0,3}(<details\b[^>]*>)\s*<summary\b[^>]*>/i.exec(source);
      if (!opening) return undefined;

      const summaryEnd = findSummaryEnd(source, opening[0].length);
      if (!summaryEnd) return undefined;

      const closing = findDetailsClosingTag(source, summaryEnd.tagEnd);
      if (!closing) return undefined;

      // Consume a single trailing newline when not followed by a blank line so consecutive
      // blocks start cleanly at `<details>` instead of triggering full-document start scans.
      let rawEnd = closing.rawEnd;
      if (source[rawEnd] === '\r' && source[rawEnd + 1] === '\n' && source[rawEnd + 2] !== '\r' && source[rawEnd + 2] !== '\n') {
        rawEnd += 2;
      } else if (source[rawEnd] === '\n' && source[rawEnd + 1] !== '\n') {
        rawEnd += 1;
      }

      const raw = source.slice(0, rawEnd);
      const summarySource = source.slice(opening[0].length, summaryEnd.contentEnd);
      const bodySource = source
        .slice(summaryEnd.tagEnd, closing.end)
        .replace(/^\r?\n+/, '')
        .replace(/\r?\n+$/, '');

      return {
        type: TIPTAP_DETAILS_NODE_NAME,
        raw,
        open: parseDetailsOpenAttribute(opening[1]),
        summary: lexer.inlineTokens(summarySource),
        tokens: bodySource ? lexer.blockTokens(bodySource) : [],
      };
    },
  },

  parseMarkdown(token, helpers) {
    const rawTokens = (token.tokens ?? []).map((child) =>
      child.type === 'text' ? {...child, type: 'paragraph'} : child,
    );
    const body = helpers.parseChildren(rawTokens);
    return helpers.createNode(this.name, {open: Boolean(token.open)}, [
      helpers.createNode(TIPTAP_DETAILS_SUMMARY_NODE_NAME, {}, helpers.parseInline(token.summary ?? [])),
      ...(body.length ? body : [{type: 'paragraph'}]),
    ]);
  },

  renderMarkdown(node, helpers) {
    const children = node.content ?? [];
    const [summary, ...rest] = children;
    const summaryMarkdown = summary
      ? helpers.renderChildren([summary])
      : '<summary></summary>';
    const isEmptyBody =
      rest.length === 1 &&
      rest[0].type === 'paragraph' &&
      !rest[0].content?.length &&
      !rest[0].attrs?.textAlign;
    const bodyMarkdown = isEmptyBody ? '' : helpers.renderChildren(rest, '\n\n');
    const openAttr = node.attrs?.open ? ' open' : '';
    return bodyMarkdown
      ? `<details${openAttr}>\n${summaryMarkdown}\n\n${bodyMarkdown}\n\n</details>`
      : `<details${openAttr}>\n${summaryMarkdown}\n\n</details>`;
  },
});
