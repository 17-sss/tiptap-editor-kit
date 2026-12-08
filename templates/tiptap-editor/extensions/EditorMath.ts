import {BlockMath, InlineMath} from '@tiptap/extension-mathematics';
import 'katex/dist/katex.min.css';

import {renderMarkdownAtomLink} from '../markdown';

const inlineDollar = /^\$(?![\s$])((?:\\[^\r\n]|[^\\$\r\n])+?)\$(?![\w$])/;
const inlineParentheses = /^\\\(((?:\\[^\r\n]|[^\\\r\n])+?)\\\)/;
const blockDollar = /^ {0,3}\$\$(?!\$)((?:\\[\s\S]|[^\\$])+?)\$\$[ \t]*(?=\n|$)/;
const blockBrackets = /^ {0,3}\\\[((?:\\[\s\S]|[^\\])+?)\\\][ \t]*(?=\n|$)/;

export const EditorInlineMath = InlineMath.extend({
  addInputRules: () => [],
  // Explicit delimiters survive adjacent words and formulas when reopened.
  renderMarkdown: (node) => renderMarkdownAtomLink(node, `\\(${node.attrs?.latex ?? ''}\\)`),
  markdownTokenizer: {
    name: 'inlineMath',
    level: 'inline',
    start: (source) => source.search(/\$|\\\(/),
    tokenize(source) {
      const match = inlineParentheses.exec(source) ?? inlineDollar.exec(source);
      if (!match || !match[1].trim()) return undefined;
      if (source.startsWith('$') && /\s$/.test(match[1])) return undefined;

      return {type: 'inlineMath', raw: match[0], latex: match[1].trim()};
    },
  },
}).configure({katexOptions: {throwOnError: false, trust: false}});

export const EditorBlockMath = BlockMath.extend({
  addInputRules: () => [],
  markdownTokenizer: {
    name: 'blockMath',
    level: 'block',
    start(source) {
      const boundary = source.search(/\n {0,3}(?:\$\$|\\\[)/);
      return boundary === -1 ? -1 : boundary + 1;
    },
    tokenize(source) {
      const match = blockBrackets.exec(source) ?? blockDollar.exec(source);
      if (!match || !match[1].trim()) return undefined;

      return {type: 'blockMath', raw: match[0], latex: match[1].trim()};
    },
  },
}).configure({katexOptions: {throwOnError: false, trust: false}});
