import {encodeHtmlEntities, type JSONContent} from '@tiptap/core';
import {StarterKit} from '@tiptap/starter-kit';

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
  addExtensions() {
    return (this.parent?.() ?? []).map((extension) => {
      // Markdown allows a code span inside a link or another inline mark.
      if (extension.name === 'code') return extension.extend({excludes: ''});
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
