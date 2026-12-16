import type {JSONContent, MarkdownParseHelpers, MarkdownRendererHelpers, MarkdownToken} from '@tiptap/core';
import {TaskItem, TaskList} from '@tiptap/extension-list';

import {markdownBlockHtml} from '../markdown';
import {preservedBlockHtml} from './EditorMarkdown';

const taskTokenizer = TaskList.config.markdownTokenizer;
export const MarkdownTaskList = taskTokenizer ? TaskList.extend({
  markdownTokenizer: {
    ...taskTokenizer,
    tokenize(source, tokens, lexer) {
      // Marked can invoke tokenize directly. Reuse the extension's prefix test
      // before its indented block parser splits the entire remaining source.
      if (typeof taskTokenizer.start === 'function' && taskTokenizer.start(source) === -1) return;
      // Leave complete paragraph separators on either side for the block lexer.
      if (/^[ \t]*\n/.test(source)) return;
      const token = taskTokenizer.tokenize(source, tokens, lexer);
      if (token?.raw?.endsWith('\n') && source[token.raw.length] === '\n') {
        return {...token, raw: token.raw.slice(0, -1)};
      }
      return token;
    },
  },
}) : TaskList;

function listBlocks(tokens: MarkdownToken[] = []) {
  // Marked uses text tokens for paragraphs in tight lists.
  return tokens.map((child) => child.type === 'text' ? {...child, type: 'paragraph'} : child);
}

export const MarkdownTaskItem = TaskItem.extend({
  parseMarkdown(token, helpers) {
    // Checkbox labels are tokenized inline, even when the first line is a saved paragraph.
    const text = token.text;
    const blocks = text?.startsWith('<p ') && markdownBlockHtml.test(text)
      ? helpers.parseChildren([{type: preservedBlockHtml, raw: text, text}]) : [];
    const first = blocks.length === 1 && blocks[0].type === 'paragraph'
      ? blocks[0] : {type: 'paragraph', content: helpers.parseInline(token.tokens ?? [])};
    const nested = token.nestedTokens ? helpers.parseChildren(listBlocks(token.nestedTokens)) : [];
    return {type: 'taskItem', attrs: {checked: Boolean(token.checked)}, content: [first, ...nested]};
  },
  renderMarkdown(node, helpers) {
    const prefix = node.attrs?.checked ? '- [x] ' : '- [ ] ';
    const content = (node.content ?? []).map((block, index) => {
      // Separate siblings and lists that cannot interrupt a paragraph (empty bullets, 2., etc.).
      const separator = index === 0 ? '' : index === 1 && block.type === 'taskList' ? '\n' : '\n\n';
      return separator + (helpers.renderChild?.(block, index) ?? helpers.renderChildren([block]));
    }).join('');
    return prefix + content.replace(/\n(?=.)/g, '\n  ');
  },
});

export function parseListItem(token: MarkdownToken, helpers: MarkdownParseHelpers): JSONContent {
  const content = helpers.parseChildren(listBlocks(token.tokens));
  if (content[0]?.type !== 'paragraph') content.unshift({type: 'paragraph'});
  return {type: 'listItem', content};
}

export function parseOrderedList(token: MarkdownToken, helpers: MarkdownParseHelpers): JSONContent[] | JSONContent {
  if (!token.ordered) return [];
  return {
    type: 'orderedList',
    attrs: {start: token.start ?? 1, type: token.typeMarker ?? null},
    content: helpers.parseChildren(token.items ?? []),
  };
}

export function renderList(node: JSONContent, helpers: MarkdownRendererHelpers, index: number) {
  const ordered = node.type === 'orderedList';
  const start = Number(node.attrs?.start ?? 1);
  // Adjacent lists of the same kind must use different markers or Markdown merges them.
  const marker = ordered ? (index % 2 ? ')' : '.') : (index % 2 ? '+' : '-');

  return (node.content ?? []).map((item, i) => {
    const prefix = ordered ? `${start + i}${marker}` : marker;
    const indent = ' '.repeat(prefix.length + 1);
    const blocks = (item.content ?? []).map((block, j) => helpers.renderChild?.(block, j) ?? helpers.renderChildren([block]));
    if (!blocks[0]) blocks.shift();
    if (!blocks.length) return prefix;
    const content = blocks.join('\n\n').replace(/\n(?=.)/g, `\n${indent}`);
    // A rule on the same line as a bullet is read as a top-level thematic break.
    return !ordered && /^---$/.test(blocks[0]) ? `${prefix}\n${indent}${content}` : `${prefix} ${content}`;
  }).join('\n');
}
