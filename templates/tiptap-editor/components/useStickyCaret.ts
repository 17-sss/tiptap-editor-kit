import {useEffect} from 'react';
import type {Editor} from '@tiptap/core';
import {Selection, TextSelection} from '@tiptap/pm/state';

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

    const cancel = () => {
      win.cancelAnimationFrame(frame);
      frame = 0;
    };
    const afterEdit = (event: KeyboardEvent | InputEvent | CompositionEvent) => {
      if (frame || ('isComposing' in event && event.isComposing)) return;
      const selection = doc.getSelection();
      const node = selection?.focusNode;
      const offset = selection?.focusOffset;
      const revision = editor.state.doc;
      const committed = event.type === 'compositionend';
      frame = win.requestAnimationFrame(() => {
        frame = 0;
        const next = doc.getSelection();
        if (committed || revision !== editor.state.doc || node !== next?.focusNode || offset !== next?.focusOffset) {
          revealCaret();
        }
      });
    };
    // ProseMirror can mistake an intentional Home immediately after focus for
    // a browser reset to the start of the document. Keep the native key action.
    let home = false;
    const clearHome = () => { home = false; };
    const syncHome = () => {
      if (!home || editor.isDestroyed || editor.view.composing || !editor.view.hasFocus()) return;
      const selection = doc.getSelection();
      if (!selection?.isCollapsed || !selection.focusNode || !dom.contains(selection.focusNode)) return;
      const {state, view} = editor;
      const start = Selection.atStart(state.doc);
      if (!(start instanceof TextSelection) || start.eq(state.selection)) return;
      if (view.posAtDOM(selection.focusNode, selection.focusOffset) !== start.from) return;
      home = false;
      view.dispatch(state.tr.setSelection(start));
    };
    const onKeyDown = (event: KeyboardEvent) => {
      syncHome();
      home = event.key === 'Home' && !event.shiftKey && !event.isComposing;
      afterEdit(event);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key !== 'Home') return;
      syncHome();
      clearHome();
    };
    doc.addEventListener('selectionchange', syncHome, true);
    dom.addEventListener('keydown', onKeyDown, true);
    dom.addEventListener('keyup', onKeyUp, true);
    dom.addEventListener('blur', clearHome);
    dom.addEventListener('beforeinput', afterEdit, true);
    dom.addEventListener('compositionend', afterEdit, true);
    dom.addEventListener('compositionstart', cancel, true);
    root.addEventListener('pointerdown', cancel, true);
    root.addEventListener('wheel', cancel, {capture: true, passive: true});
    return () => {
      doc.removeEventListener('selectionchange', syncHome, true);
      dom.removeEventListener('keydown', onKeyDown, true);
      dom.removeEventListener('keyup', onKeyUp, true);
      dom.removeEventListener('blur', clearHome);
      dom.removeEventListener('beforeinput', afterEdit, true);
      dom.removeEventListener('compositionend', afterEdit, true);
      dom.removeEventListener('compositionstart', cancel, true);
      root.removeEventListener('pointerdown', cancel, true);
      root.removeEventListener('wheel', cancel, true);
      cancel();
    };
  }, [editor, editable]);
}
