import {Extension, type Editor, type JSONContent} from '@tiptap/core';
import {Markdown} from '@tiptap/markdown';
import {DOMParser as ProseMirrorDOMParser, type Schema} from '@tiptap/pm/model';
import {Marked, type marked} from 'marked';

import {sanitizeDocumentHtml} from '../documentHtml';
import {markdownBlockHtml, markdownInlineHtmlEnd, markdownInlineHtmlStart, serializeMarkdownDocument, tokenizeMarkdownEntity} from '../markdown';

export const preservedBlockHtml = 'tiptapPreservedBlockHtml';
const PreservedBlockHtml = Extension.create<{schema?: Schema}>({
  name: preservedBlockHtml,
  markdownTokenizer: {
    name: preservedBlockHtml,
    level: 'block',
    start: () => -1,
    tokenize(source) {
      const text = markdownBlockHtml.exec(source)?.[0];
      if (!text) return undefined;
      // Consume a single line ending. Leave blank lines for Markdown's paragraph parser.
      const raw = source[text.length] === '\n' && source[text.length + 1] !== '\n' ? text + '\n' : text;
      return {type: preservedBlockHtml, raw, text};
    },
  },
  parseMarkdown(token) {
    const schema = this.options.schema;
    if (!schema || !token.text || typeof window === 'undefined') return [];
    const fragment = sanitizeDocumentHtml(token.text);
    return ProseMirrorDOMParser.fromSchema(schema).parse(fragment, {preserveWhitespace: 'full'}).toJSON().content ?? [];
  },
});

const preservedInlineHtml = 'tiptapPreservedInlineHtml';
const PreservedInlineHtml = Extension.create<{schema?: Schema}>({
  name: preservedInlineHtml,
  markdownTokenizer: {
    name: preservedInlineHtml,
    level: 'inline',
    start: (source) => source.indexOf(markdownInlineHtmlStart),
    tokenize(source) {
      if (!source.startsWith(markdownInlineHtmlStart)) return undefined;
      const end = source.indexOf(markdownInlineHtmlEnd, markdownInlineHtmlStart.length);
      if (end === -1) return undefined;
      return {type: preservedInlineHtml, raw: source.slice(0, end + markdownInlineHtmlEnd.length)};
    },
  },
  parseMarkdown(token) {
    const schema = this.options.schema;
    if (!schema || !token.raw || typeof window === 'undefined') return {type: 'text', text: token.raw ?? ''};
    const html = new window.DOMParser().parseFromString(token.raw, 'text/html');
    const wrapper = html.body.firstElementChild;
    if (!wrapper) return [];
    // The normal HTML-token parser trims whitespace at the fragment's edges.
    const paragraph = ProseMirrorDOMParser.fromSchema(schema).parse(wrapper, {
      topNode: schema.nodes.paragraph.create(),
      preserveWhitespace: 'full',
    });
    const content: JSONContent[] = [];
    paragraph.forEach((node) => content.push(node.toJSON()));
    return content;
  },
});

// A host can feed getMarkdown() straight back into content on every change.
// Keep only the latest result per editor, never a copy for every undo step.
const latestExport = new WeakMap<Editor, {doc: Editor['state']['doc']; source: string}>();

export function isCurrentMarkdown(editor: Editor, source: string) {
  const saved = latestExport.get(editor);
  return saved?.doc === editor.state.doc && saved.source === source;
}

export const EditorMarkdown = Markdown.extend({
  onBeforeCreate(event) {
    this.parent?.(event);
    this.editor.markdown?.registerExtension(PreservedBlockHtml.configure({schema: this.editor.schema}));
    this.editor.markdown?.registerExtension(PreservedInlineHtml.configure({schema: this.editor.schema}));
    this.editor.getMarkdown = () => {
      const source = serializeMarkdownDocument(this.editor);
      latestExport.set(this.editor, {doc: this.editor.state.doc, source});
      return source;
    };
  },

  addOptions() {
    return {
      ...this.parent?.(),
      // Use a local tokenizer so host applications keep their own Markdown rules.
      marked: new Marked({
        extensions: [{
          name: 'tiptapMarkdownEntity',
          level: 'inline',
          start: (source) => source.indexOf('&'),
          tokenizer: tokenizeMarkdownEntity,
        }],
        tokenizer: {
          br(source) {
            const match = /^(?: {2,}|\\)\n(?!\s*$)[ \t]*/.exec(source);
            return match ? {type: 'br', raw: match[0]} : false;
          },
          del(source) {
            return /^~~(?!~)/.test(source) ? false : undefined;
          },
        },
      }) as unknown as typeof marked,
    };
  },
});
