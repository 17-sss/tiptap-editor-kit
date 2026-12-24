import {Extension} from '@tiptap/core';
import {Plugin} from '@tiptap/pm/state';

import {insertDocumentBlocks} from '../documentBlocks';
import {hasMarkdownFormatting, markdownBlockHtml, markdownInlineHtmlStart, parseMarkdownDocument} from '../markdown';

const MAX_MARKDOWN_PASTE_LENGTH = 2 * 1024 * 1024;
const markdownPunctuation = /[#$*+\-=>\[\\_`|~]| {2,}\r?\n|^(?: {4}|\t| {0,3}\d+[.)][ \t]|:::callout\b|<details\b[^>]*>\s*<summary\b)/im;
const leadingHtmlTag = /^\s*<(?:\/?[a-z][\w-]*(?=[ \t/>])|!)/i;
const markdownDetailsStart = /^<details\b[^>]*>\s*<summary\b/i;

export const PasteMarkdown = Extension.create({
  name: 'pasteMarkdown',
  priority: 1000,

  addProseMirrorPlugins() {
    const {editor} = this;
    return [
      new Plugin({
        props: {
          handlePaste(view, event) {
            const {$from} = view.state.selection;
            if ($from.parent.type.spec.code) return false;

            const clipboard = event.clipboardData;
            if (!clipboard || clipboard.getData('text/html').trim()) return false;

            const text = clipboard.getData('text/plain');
            if (!text || text.length > MAX_MARKDOWN_PASTE_LENGTH || !markdownPunctuation.test(text)) return false;
            const trimmedStart = text.trimStart();
            if (leadingHtmlTag.test(text) && !trimmedStart.startsWith(markdownInlineHtmlStart) &&
                !markdownBlockHtml.test(trimmedStart) && !markdownDetailsStart.test(trimmedStart)) return false;

            try {
              const document = parseMarkdownDocument(editor, text);
              return hasMarkdownFormatting(document, text) && insertDocumentBlocks(editor, document.content);
            } catch {
              return false;
            }
          },
        },
      }),
    ];
  },
});
