import type {Editor} from '@tiptap/core';
import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight';
import {TextSelection} from '@tiptap/pm/state';
import {ReactNodeViewRenderer} from '@tiptap/react';

import {CodeBlockNodeView} from '../components/CodeBlockNodeView';

interface CodeBlockTextRange {
  from: number;
  to: number;
}

const CODE_BLOCK_CONTROL_SELECTOR = '[data-tiptap-code-control="true"]';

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

export const CodeBlockWithCopy = CodeBlockLowlight.extend({
  priority: 1000,

  parseMarkdown(token, helpers) {
    // The base handler checks for a fence at the start of the raw token.
    const raw = token.raw?.replace(/^ {1,3}(?=`{3,}|~{3,})/, '');
    return this.parent?.({...token, raw}, helpers) ?? [];
  },

  addKeyboardShortcuts() {
    const parentShortcuts = this.parent?.() ?? {};

    return {
      ...parentShortcuts,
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
