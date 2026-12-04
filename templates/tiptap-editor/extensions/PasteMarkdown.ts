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

            const clipboard = event.clipboardData;
            if (!clipboard || clipboard.getData('text/html').trim()) return false;

            const text = clipboard.getData('text/plain');
            if (!text || !looksLikeMarkdown(text)) {
              return false;
            }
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
    /(?:^|\s)_{1,2}[^_\n]+_{1,2}(?!\w)/.test(text) || // _italic_ or __bold__
    /~~[^~\n]+~~/.test(text) || // ~~strike~~
    /==[^=\n]+==/.test(text) || // ==highlight==
    /`[^`]+`/.test(text) || // `code`
    /\[[^\]]+\]\([^)]+\)/.test(text) || // [link](url)
    /^[-*+]\s/m.test(text) || // list
    /^\d+\.\s/m.test(text) || // ordered list
    /^>\s/m.test(text) || // quote
    /^```/m.test(text) // code block
  );
}
