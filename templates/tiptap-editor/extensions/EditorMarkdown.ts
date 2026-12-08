import {Markdown} from '@tiptap/markdown';
import {StarterKit} from '@tiptap/starter-kit';
import {Marked, type marked} from 'marked';

export const MarkdownStarterKit = StarterKit.extend({
  addExtensions() {
    return (this.parent?.() ?? []).map((extension) => {
      if (extension.name !== 'paragraph') return extension;

      return extension.extend({
        renderMarkdown(node, helpers, context) {
          // Tiptap escapes literal brackets as \[ and \], which also delimit display math.
          return (this.parent?.(node, helpers, context) ?? '').replace(/^( {0,3})\\\[/gm, '$1&#91;');
        },
      });
    });
  },
});

export const EditorMarkdown = Markdown.extend({
  addOptions() {
    return {
      ...this.parent?.(),
      // Use a local tokenizer so host applications keep their own Markdown rules.
      marked: new Marked({
        tokenizer: {
          del(source) {
            return /^~~(?!~)/.test(source) ? false : undefined;
          },
        },
      }) as unknown as typeof marked,
    };
  },
});
