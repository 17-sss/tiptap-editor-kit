import type {JSONContent, MarkdownParseHelpers, MarkdownRendererHelpers, MarkdownToken} from '@tiptap/core';
import {TaskList} from '@tiptap/extension-list';

const taskTokenizer = TaskList.config.markdownTokenizer;
export const MarkdownTaskList = taskTokenizer ? TaskList.extend({
  markdownTokenizer: {
    ...taskTokenizer,
    tokenize(source, tokens, lexer) {
      // Marked can invoke tokenize directly. Reuse the extension's prefix test
      // before its indented block parser splits the entire remaining source.
      if (typeof taskTokenizer.start === 'function' && taskTokenizer.start(source) === -1) return;
      return taskTokenizer.tokenize(source, tokens, lexer);
    },
  },
}) : TaskList;

export function parseListItem(token: MarkdownToken, helpers: MarkdownParseHelpers): JSONContent {
  // Marked uses text tokens for paragraphs in tight lists.
  const blocks = (token.tokens ?? []).map((child) => child.type === 'text' ? {...child, type: 'paragraph'} : child);
  const content = helpers.parseChildren(blocks);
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
