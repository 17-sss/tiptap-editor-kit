import {Extension} from '@tiptap/core';
import {Plugin} from '@tiptap/pm/state';

import '@tiptap/markdown';

export const PasteMarkdown = Extension.create({
  name: 'pasteMarkdown',
  priority: 1000,

  addProseMirrorPlugins() {
    const {editor} = this;
    return [
      new Plugin({
        props: {
          handlePaste(view, event) {
            if (view.state.selection.$from.parent.type.spec.code) return false;

            const text = event.clipboardData?.getData('text/plain');
            if (!text || !looksLikeMarkdown(text)) {
              return false;
            }
            event.preventDefault();
            return editor.commands.insertContent(text, {
              contentType: 'markdown',
            });
          },
        },
      }),
    ];
  },
});

function looksLikeMarkdown(text: string) {
  return (
    /^#{1,6}\s/m.test(text) || // # 제목
    /\*\*[^*]+\*\*/.test(text) || // **bold**
    /\*[^*]+\*/.test(text) || // *italic*
    /`[^`]+`/.test(text) || // `code`
    /\[[^\]]+\]\([^)]+\)/.test(text) || // [link](url)
    /^[-*+]\s/m.test(text) || // list
    /^\d+\.\s/m.test(text) || // ordered list
    /^>\s/m.test(text) || // quote
    /^```/m.test(text) // code block
  );
}
