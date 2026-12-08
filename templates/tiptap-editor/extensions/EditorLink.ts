import type {MarkdownParseHelpers, MarkdownToken} from '@tiptap/core';
import {Link} from '@tiptap/extension-link';

import {isSafeHref} from '../functions';
import {decodeMarkdownEntities, renderMarkdownDestination} from '../markdown';

function parseLinkLabel({raw, text, tokens}: MarkdownToken, helpers: MarkdownParseHelpers) {
  // Marked unescapes brackets in the outer label before tokenizing its nested image.
  if (helpers.tokenizeInline && raw?.startsWith('[') && text?.includes('![') && /\\[\[\]]/.test(raw)) {
    let end = 1;
    for (const character of text) {
      if (raw[end] === '\\' && (raw[end + 1] === '[' || raw[end + 1] === ']')) end += 1;
      if (!raw.startsWith(character, end)) break;
      end += character.length;
    }
    const label = raw.slice(1, end);
    if (raw[end] === ']' && label.replace(/\\([\[\]])/g, '$1') === text) {
      return helpers.parseInline(helpers.tokenizeInline(label));
    }
  }
  return helpers.parseInline(tokens ?? []);
}

export const EditorLink = Link.extend({
  parseMarkdown(token, helpers) {
    const content = parseLinkLabel(token, helpers);
    const href = decodeMarkdownEntities(token.href ?? '');
    const {protocols, defaultProtocol, isAllowedUri} = this.options;
    const defaultValidate = (url: string) => isSafeHref(url, protocols);
    if (!defaultValidate(href) || !isAllowedUri(href, {protocols, defaultProtocol, defaultValidate})) return content;

    const link = {type: 'link', attrs: {href, title: token.title ? decodeMarkdownEntities(token.title) : null}};
    // The same link covers text and inline atoms, including any URL inside the label.
    return content.map((node) => {
      if (node.type !== 'text' && node.type !== 'image' && node.type !== 'inlineImage' && node.type !== 'inlineMath') return node;
      return {...node, marks: [...(node.marks ?? []).filter(({type}) => type !== 'link'), link]};
    });
  },

  renderMarkdown(node, helpers) {
    const label = helpers.renderChildren(node);
    const {href = '', title} = node.attrs ?? {};
    return `[${label}](${renderMarkdownDestination(href, title)})`;
  },
});
