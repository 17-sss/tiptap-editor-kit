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
            const {$from, $to} = view.state.selection;
            if ($from.parent.type.spec.code) return false;

            const clipboard = event.clipboardData;
            if (!clipboard || clipboard.getData('text/html').trim()) return false;

            const text = clipboard.getData('text/plain');
            if (!text) return false;
            const markdown = looksLikeMarkdown(text);
            if (!markdown && !looksLikeMarkdownTable(text)) return false;

            const blocks = editor.markdown?.parse(text).content;
            if (!blocks?.length) return false;
            if (!markdown && !blocks.some((block) => block.type === 'table')) return false;

            const [block] = blocks;
            const insideTextBlock = $from.parent.inlineContent && $from.sameParent($to);
            // A standalone Markdown paragraph wraps inline marks even when pasted mid-sentence.
            const content = blocks.length === 1 && block.type === 'paragraph' && insideTextBlock
              ? block.content
              : blocks;
            return Boolean(content?.length && editor.commands.insertContent(content));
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
    /^ {0,3}(?:`{3,}|~{3,})/m.test(text) // fenced code block
  );
}

function looksLikeMarkdownTable(text: string) {
  if (!text.includes('|')) return false;

  const lines = text.split(/\r?\n/);
  return lines.some((line, index) =>
    index > 0 && lines[index - 1].includes('|') &&
    /[|:]/.test(line) && line.includes('-') && /^[ \t|:-]+$/.test(line),
  );
}
