import {Markdown} from '@tiptap/markdown';
import {Marked, type marked} from 'marked';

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
