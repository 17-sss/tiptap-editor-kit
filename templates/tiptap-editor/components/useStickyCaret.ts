import {useEffect} from 'react';
import type {Editor} from '@tiptap/core';

export function useStickyCaret(editor: Editor | null, editable: boolean) {
  useEffect(() => {
    if (!editor || !editable) return;
    const dom = editor.view.dom;
    const doc = dom.ownerDocument;
    const win = doc.defaultView;
    const box = dom.closest<HTMLElement>('.tiptap-editor-content-box');
    const root = box?.parentElement;
    if (!box || !root || !win) return;
    let frame = 0;

    const revealCaret = () => {
      const bar = root.querySelector(':scope > .tiptap-editor-toolbar-frame');
      const selection = doc.getSelection();
      if (!bar || !selection?.focusNode || !dom.contains(selection.focusNode) || !editor.view.hasFocus()) return;
      const range = doc.createRange();
      range.setStart(selection.focusNode, selection.focusOffset);
      range.collapse(true);
      const rect = range.getBoundingClientRect();
      // An empty text block can have a collapsed DOM range with no client rect.
      const caretTop = rect.height ? rect.top : editor.view.coordsAtPos(
        editor.view.posAtDOM(selection.focusNode, selection.focusOffset),
      ).top;
      const overlap = bar.getBoundingClientRect().bottom - caretTop;
      if (overlap <= 0) return;

      // A bounded editor scrolls its body; an auto-height editor shares the toolbar's scrollport.
      if (box.scrollHeight > box.clientHeight + 1) {
        box.scrollTop -= Math.ceil(overlap);
        return;
      }
      for (let el: HTMLElement | null = root; el && el !== doc.body; el = el.parentElement) {
        if (/(auto|scroll|hidden)/.test(win.getComputedStyle(el).overflowY)) {
          el.scrollTop -= Math.ceil(overlap);
          return;
        }
      }
      win.scrollBy({top: -Math.ceil(overlap), behavior: 'instant'});
    };

    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== 'ArrowUp' || event.isComposing) return;
      win.cancelAnimationFrame(frame);
      frame = win.requestAnimationFrame(revealCaret);
    };
    dom.addEventListener('keydown', handleKey, true);
    return () => {
      dom.removeEventListener('keydown', handleKey, true);
      win.cancelAnimationFrame(frame);
    };
  }, [editor, editable]);
}
