import {encodeHtmlEntities, type JSONContent, type MarkdownRendererHelpers, type RenderContext} from '@tiptap/core';
import {closeHistory} from '@tiptap/pm/history';
import {Plugin} from '@tiptap/pm/state';
import {StarterKit} from '@tiptap/starter-kit';

import {headingAnchor} from '../documentHtml';
import {applySelectedBlock} from '../selectedBlock';
import {parseListItem, parseOrderedList, renderList} from './MarkdownLists';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    editorHistory: {
      /** Start a new undo group when a host takes a save snapshot. */
      closeHistoryGroup: () => ReturnType;
    };
  }
}

function renderStandaloneInlineImage(node: JSONContent) {
  const [image, next] = node.content ?? [];
  if (next || image?.type !== 'inlineImage' || image.marks?.some(({type}) => type === 'link')) return undefined;
  if (typeof image.attrs?.src !== 'string') return undefined;

  const attrs = ['src', 'alt', 'title', 'width', 'height'].flatMap((name) => {
    const value = image.attrs?.[name];
    if (value == null) return [];
    return [`${name}="${encodeHtmlEntities(String(value)).replace(/"/g, '&quot;')}"`];
  });
  return `<img data-tiptap-inline-image="" ${attrs.join(' ')}>`;
}

export const EditorStarterKit = StarterKit.extend({
  addGlobalAttributes() {
    return [{types: ['heading'], attributes: {id: {default: null, keepOnSplit: false, ...headingAnchor('id')}}}];
  },

  addProseMirrorPlugins() {
    return [new Plugin({
      appendTransaction(_transactions, previous, state) {
        // A mid-heading split copies all attributes, even those with keepOnSplit disabled.
        const before = previous.selection.$from;
        const {$from} = state.selection;
        const {parent} = $from;
        if (state.doc === previous.doc || $from.parentOffset || parent.type.name !== 'heading' || !parent.attrs.id) return null;
        if (before.parent.type !== parent.type || before.parent.attrs.id !== parent.attrs.id) return null;

        const pos = $from.before();
        const left = state.doc.resolve(pos).nodeBefore;
        if (left?.type !== parent.type || left.attrs.id !== parent.attrs.id || pos - left.nodeSize !== before.before()) return null;
        return state.tr.setNodeAttribute(pos, 'id', null);
      },
    })];
  },

  addCommands() {
    return {
      ...this.parent?.(),
      closeHistoryGroup: () => ({tr, dispatch}) => {
        if (dispatch) closeHistory(tr);
        return true;
      },
    };
  },

  addExtensions() {
    return (this.parent?.() ?? []).map((extension) => {
      // Markdown allows a code span inside a link or another inline mark.
      if (extension.name === 'code') return extension.extend({excludes: ''});
      if (extension.name === 'blockquote') return extension.extend({
        addKeyboardShortcuts() {
          return {
            ...this.parent?.(),
            'Mod-Shift-b': () => this.editor.commands.command(applySelectedBlock('blockquote')),
          };
        },
      });
      if (extension.name === 'heading') return extension.extend({
        renderMarkdown: (node, helpers) => `${'#'.repeat(Number(node.attrs?.level ?? 1))}${node.content?.length ? ` ${helpers.renderChildren(node.content)}` : ''}`,
      });
      if (extension.name === 'listItem') return extension.extend({parseMarkdown: parseListItem});
      if (extension.name === 'bulletList' || extension.name === 'orderedList') return extension.extend({
        ...(extension.name === 'orderedList' && {
          // Use Marked's container-aware lexer instead of re-lexing individual list lines.
          markdownTokenizer: {name: 'orderedList', level: 'block', start: () => -1, tokenize: () => undefined},
          parseMarkdown: parseOrderedList,
        }),
        renderMarkdown: (node: JSONContent, helpers: MarkdownRendererHelpers, context: RenderContext) => renderList(node, helpers, context.index),
      });
      // The two-space syntax is discarded at either end of a paragraph.
      if (extension.name === 'hardBreak') return extension.extend({renderMarkdown: () => '<br>'});
      if (extension.name === 'paragraph') return extension.extend({
        renderMarkdown(node, helpers, context) {
          // A bare Markdown image on its own line is imported as a block image.
          return renderStandaloneInlineImage(node) ?? this.parent?.(node, helpers, context) ?? '';
        },
      });
      return extension;
    });
  },
});
