import {InputRule, type Command, type Editor} from '@tiptap/core';
import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight';
import {TextSelection} from '@tiptap/pm/state';
import {ReactNodeViewRenderer} from '@tiptap/react';

import {CodeBlockNodeView} from '../components/CodeBlockNodeView';
import {decodeMarkdownEntities} from '../markdown';
import {applySelectedBlock, canConvertToCode} from '../selectedBlock';

interface CodeBlockTextRange {
  from: number;
  to: number;
}

const CODE_BLOCK_CONTROL_SELECTOR = '[data-tiptap-code-control="true"]';

function removeCodeIndent(line: string, width: number) {
  let index = 0;
  let column = 0;
  while (column < width && (line[index] === ' ' || line[index] === '\t')) {
    column += line[index] === '\t' ? 4 - column % 4 : 1;
    index += 1;
  }
  return ' '.repeat(Math.max(0, column - width)) + line.slice(index);
}

const getCurrentCodeBlockTextRange = (editor: Editor): CodeBlockTextRange | null => {
  const codeBlockType = editor.schema.nodes.codeBlock;
  if (!codeBlockType) return null;

  const {from, $from} = editor.state.selection;
  if ($from.parent.type === codeBlockType) {
    return {from: $from.start(), to: $from.end()};
  }

  const nodeAfter = $from.nodeAfter;
  if (nodeAfter?.type !== codeBlockType) return null;

  return {
    from: from + 1,
    to: from + nodeAfter.nodeSize - 1,
  };
};

function protectInlineContent(command?: Command): Command {
  return (props) => canConvertToCode(props.tr.doc, props.tr.selection) && (command?.(props) ?? false);
}

export const CodeBlockWithCopy = CodeBlockLowlight.extend({
  priority: 1000,

  addCommands() {
    const parent = this.parent?.();
    return {
      ...parent,
      setCodeBlock: (attrs) => protectInlineContent(parent?.setCodeBlock?.(attrs)),
      toggleCodeBlock: (attrs) => protectInlineContent(parent?.toggleCodeBlock?.(attrs)),
    };
  },

  addInputRules() {
    return (this.parent?.() ?? []).map((rule) => new InputRule({
      ...rule,
      handler: (props) => canConvertToCode(props.state.doc, props.range) ? rule.handler(props) : null,
    }));
  },

  parseMarkdown(token, helpers) {
    const language = decodeMarkdownEntities(token.lang?.trim().split(/[ \t]/, 1)[0] ?? '') || null;
    let text = token.text ?? '';
    const fenceIndent = /^ {1,3}(?=`{3,}|~{3,})/.exec(token.raw ?? '')?.[0].length;
    if (text && token.raw && (fenceIndent || token.codeBlockStyle === 'indented')) {
      const lines = token.raw.split('\n').slice(fenceIndent ? 1 : 0);
      text = lines.slice(0, text.split('\n').length).map((line) => removeCodeIndent(line, fenceIndent ?? 4)).join('\n');
    }
    return helpers.createNode('codeBlock', {language}, text ? [helpers.createTextNode(text)] : []);
  },

  renderMarkdown(node) {
    const language = String(node.attrs?.language ?? '').trim().split(/\s/, 1)[0];
    const text = (node.content ?? []).map((child) => child.text ?? '').join('');
    const useTildes = language.includes('`');
    let length = 3;
    for (const run of text.matchAll(useTildes ? /~+/g : /`+/g)) length = Math.max(length, run[0].length + 1);
    const fence = (useTildes ? '~' : '`').repeat(length);
    const escapedLanguage = language.replace(/&/g, '&amp;');
    return `${fence}${escapedLanguage}\n${text}\n${fence}`;
  },

  addKeyboardShortcuts() {
    const parentShortcuts = this.parent?.() ?? {};

    return {
      ...parentShortcuts,
      'Mod-Alt-c': () => this.editor.commands.command(applySelectedBlock('codeBlock')),
      'Mod-a': () => {
        const range = getCurrentCodeBlockTextRange(this.editor);
        if (!range) return false;

        const {state, view} = this.editor;
        view.dispatch(
          state.tr
            .setSelection(TextSelection.create(state.doc, range.from, range.to))
            .scrollIntoView(),
        );

        return true;
      },
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(CodeBlockNodeView, {
      stopEvent: ({event}) => {
        const target = event.target;
        if (!(target instanceof HTMLElement)) return false;

        return Boolean(target.closest(CODE_BLOCK_CONTROL_SELECTOR));
      },
    });
  },
});
