import {useLayoutEffect} from 'react';
import type {Editor, EditorEvents} from '@tiptap/core';

function clearRegion(wrapper: HTMLElement) {
  wrapper.removeAttribute('tabindex');
  wrapper.removeAttribute('role');
  wrapper.removeAttribute('aria-label');
}

export function useScrollableTables(editor: Editor | null, editable: boolean, label: string) {
  useLayoutEffect(() => {
    if (editable || !editor || editor.isDestroyed) return;
    const root = editor.view.dom;
    let wrappers: HTMLElement[] = [];

    const measure = () => {
      const measurements = wrappers.map((wrapper) => ({
        wrapper,
        overflowing: wrapper.scrollWidth > wrapper.clientWidth,
      }));
      for (const {wrapper, overflowing} of measurements) {
        if (overflowing === wrapper.hasAttribute('tabindex')) continue;
        if (!overflowing) {
          clearRegion(wrapper);
          continue;
        }
        wrapper.tabIndex = 0;
        wrapper.setAttribute('role', 'region');
        wrapper.setAttribute('aria-label', label);
      }
    };
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    const refresh = () => {
      observer?.disconnect();
      wrappers = Array.from(root.querySelectorAll<HTMLElement>('.tableWrapper[data-node="table"]'));
      for (const wrapper of wrappers) {
        observer?.observe(wrapper);
        if (wrapper.firstElementChild) observer?.observe(wrapper.firstElementChild);
      }
      measure();
    };
    // Toggling preview keeps existing node views. Replacing a document can
    // create new tables even when setContent suppresses the update event.
    const onTransaction = ({transaction, appendedTransactions}: EditorEvents['transaction']) => {
      if (transaction.docChanged || appendedTransactions.some((tr) => tr.docChanged)) refresh();
    };
    refresh();
    editor.on('transaction', onTransaction);
    return () => {
      editor.off('transaction', onTransaction);
      observer?.disconnect();
      wrappers.forEach(clearRegion);
    };
  }, [editor, editable, label]);
}
