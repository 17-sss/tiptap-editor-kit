import {Node, type Editor} from '@tiptap/core';
import {closeHistory} from '@tiptap/pm/history';
import {Fragment, type Node as ProseMirrorNode, type ResolvedPos} from '@tiptap/pm/model';
import {Plugin, TextSelection} from '@tiptap/pm/state';
import {CellSelection} from '@tiptap/pm/tables';
import type {NodeView} from '@tiptap/pm/view';

import {DEFAULT_TIPTAP_LABELS, DEFAULT_TIPTAP_LOCALE} from '../labels';

export const TIPTAP_DETAILS_NODE_NAME = 'details';
export const TIPTAP_DETAILS_SUMMARY_NODE_NAME = 'detailsSummary';

const DETAILS_CONTROL_SELECTOR = '[data-tiptap-details-control="true"]';
const DETAILS_CLOSE_HISTORY_AFTER_META = 'tiptapDetailsCloseHistoryAfter';
const codeFence = /^ {0,3}(`{3,}(?!`)(?=[^`]*$)|~{3,})(.*)$/;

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

function findDetailsClosingTag(source: string, startOffset: number): {end: number; rawEnd: number} | null {
  let depth = 1;
  let fence = '';
  let offset = startOffset;
  const remainder = source.slice(startOffset);

  for (const lineMatch of remainder.matchAll(/^[^\n]*(?:\n|$)/gm)) {
    const rawLine = lineMatch[0];
    if (!rawLine) break;
    const line = rawLine.endsWith('\n') ? rawLine.slice(0, -1) : rawLine;
    const fenceMatch = codeFence.exec(line);
    if (fenceMatch) {
      const [, marker, tail] = fenceMatch;
      if (!fence) fence = marker;
      else if (marker[0] === fence[0] && marker.length >= fence.length && /^[ \t]*$/.test(tail)) fence = '';
      offset += rawLine.length;
      continue;
    }
    if (fence) {
      offset += rawLine.length;
      continue;
    }

    // Skip inline code spans on this line so literal tags inside backticks do not alter depth.
    let cursor = 0;
    while (cursor < line.length) {
      if (line[cursor] === '`') {
        let tickCount = 1;
        while (line[cursor + tickCount] === '`') tickCount += 1;
        const closingTicks = line.indexOf('`'.repeat(tickCount), cursor + tickCount);
        if (closingTicks !== -1) {
          cursor = closingTicks + tickCount;
          continue;
        }
        cursor += tickCount;
        continue;
      }

      if (line[cursor] === '<') {
        const tagMatch = /^<\/?details(?=\s|>|\/)[^>]*>/i.exec(line.slice(cursor));
        if (tagMatch) {
          const tag = tagMatch[0];
          const isClosing = tag[1] === '/';
          const isSelfClosing = !isClosing && /\/\s*>$/.test(tag);
          if (!isSelfClosing) {
            depth += isClosing ? -1 : 1;
            if (depth === 0) {
              const end = offset + cursor;
              const afterTag = end + tag.length;
              return {end, rawEnd: afterTag};
            }
          }
          cursor += tag.length;
          continue;
        }
      }
      cursor += 1;
    }

    offset += rawLine.length;
  }

  return null;
}

function findEnclosingDetailsDepth($pos: ResolvedPos) {
  for (let depth = $pos.depth; depth > 0; depth -= 1) {
    if ($pos.node(depth).type.name === TIPTAP_DETAILS_NODE_NAME) return depth;
  }
  return -1;
}

function unwrapDetailsAt(editor: Editor, depth: number) {
  const {state} = editor;
  const {$from} = state.selection;
  const detailsNode = $from.node(depth);
  const detailsPos = $from.before(depth);
  const detailsEnd = $from.after(depth);
  const paragraphType = state.schema.nodes.paragraph;
  if (!paragraphType) return false;

  const replacement: ProseMirrorNode[] = [];
  const summary = detailsNode.firstChild;
  const bodyChildren: ProseMirrorNode[] = [];
  for (let index = 1; index < detailsNode.childCount; index += 1) {
    bodyChildren.push(detailsNode.child(index));
  }

  const summaryHasContent = Boolean(summary && summary.content.size > 0);
  const bodyHasContent = bodyChildren.some(
    (child) => child.type !== paragraphType || child.content.size > 0 || child.attrs?.textAlign,
  );

  if (summary && (summaryHasContent || !bodyHasContent)) {
    replacement.push(paragraphType.create(null, summary.content));
  }
  if (bodyHasContent || !replacement.length) {
    replacement.push(...bodyChildren);
  }

  const tr = closeHistory(state.tr)
    .replaceWith(detailsPos, detailsEnd, Fragment.fromArray(replacement))
    .setMeta(DETAILS_CLOSE_HISTORY_AFTER_META, true);
  const selectionPos = Math.min(detailsPos + 1, tr.doc.content.size);
  tr.setSelection(TextSelection.near(tr.doc.resolve(selectionPos))).scrollIntoView();
  editor.view.dispatch(tr);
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
            firstBodyAfter.content.size === 0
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

        return unwrapDetailsAt(this.editor, detailsDepth);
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
          if (state.selection instanceof CellSelection) return false;

          const {$from, $to} = state.selection;
          if ($from.parent.type.spec.code) return false;

          const range = $from.blockRange($to);
          if (!range) return false;

          // Avoid nesting a details block via toolbar when already at the summary itself.
          const summaryOnly = $from.parent.type === summaryType && $from.sameParent($to);
          if (summaryOnly) return false;

          const isSingleEmptyParagraph =
            range.startIndex + 1 === range.endIndex &&
            range.parent.child(range.startIndex).type === paragraphType &&
            range.parent.child(range.startIndex).content.size === 0;

          const bodyNodes: ProseMirrorNode[] = [];
          if (isSingleEmptyParagraph) {
            bodyNodes.push(paragraphType.create());
          } else {
            for (let index = range.startIndex; index < range.endIndex; index += 1) {
              bodyNodes.push(range.parent.child(index));
            }
          }

          const detailsNode = detailsType.create(
            {open: Boolean(attributes?.open)},
            [summaryType.create(), ...bodyNodes],
          );

          if (!range.parent.canReplaceWith(range.startIndex, range.endIndex, detailsType)) {
            return false;
          }

          if (dispatch) {
            closeHistory(tr).setMeta(DETAILS_CLOSE_HISTORY_AFTER_META, true);
            tr.replaceWith(range.start, range.end, detailsNode);
            // Place caret inside the summary so the author can type a title immediately.
            tr.setSelection(TextSelection.create(tr.doc, range.start + 2)).scrollIntoView();
          }
          return true;
        },

      unsetDetails:
        () =>
        ({editor}) => {
          const detailsDepth = findEnclosingDetailsDepth(editor.state.selection.$from);
          if (detailsDepth < 0) return false;
          return unwrapDetailsAt(editor, detailsDepth);
        },

      toggleDetails:
        () =>
        ({editor, commands}) => {
          const detailsDepth = findEnclosingDetailsDepth(editor.state.selection.$from);
          if (detailsDepth >= 0) return commands.unsetDetails();
          return commands.setDetails();
        },

      setDetailsOpen:
        (open: boolean) =>
        ({state, tr, dispatch}) => {
          const detailsDepth = findEnclosingDetailsDepth(state.selection.$from);
          if (detailsDepth < 0) return false;
          const pos = state.selection.$from.before(detailsDepth);
          if (dispatch) {
            tr.setNodeAttribute(pos, 'open', Boolean(open));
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
        const $inside = editor.state.doc.resolve(Math.min(pos + 2, editor.state.doc.content.size));
        const depth = findEnclosingDetailsDepth($inside);
        if (depth < 0) return;
        editor.commands.setTextSelection($inside.pos);
        unwrapDetailsAt(editor, depth);
        editor.view.focus();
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
      const opening = /^ {0,3}(<details\b[^>]*>)\s*<summary\b[^>]*>([\s\S]*?)<\/summary>/i.exec(source);
      if (!opening) return undefined;

      const closing = findDetailsClosingTag(source, opening[0].length);
      if (!closing) return undefined;

      const raw = source.slice(0, closing.rawEnd);
      const bodySource = source
        .slice(opening[0].length, closing.end)
        .replace(/^\r?\n+/, '')
        .replace(/\r?\n+$/, '');

      return {
        type: TIPTAP_DETAILS_NODE_NAME,
        raw,
        open: parseDetailsOpenAttribute(opening[1]),
        summary: lexer.inlineTokens(opening[2]),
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
