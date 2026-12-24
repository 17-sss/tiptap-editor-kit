import {useCallback, useEffect, useLayoutEffect, useRef, useState, type FocusEvent} from 'react';

function rowIndex(panel: HTMLElement, row: Element) {
  return Array.from(panel.querySelectorAll('[data-status]')).indexOf(row);
}

export function useUploadPanel() {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const previous = useRef<HTMLElement | null>(null);
  const action = useRef<{button: HTMLElement; row: Element; index: number} | null>(null);

  const close = useCallback(() => {
    const panel = root.current;
    if (panel?.contains(panel.ownerDocument.activeElement)) trigger.current?.focus({preventScroll: true});
    setOpen(false);
  }, []);

  function onFocus(event: FocusEvent<HTMLDivElement>) {
    const {currentTarget: panel, relatedTarget: from, target} = event;
    if (from instanceof HTMLElement && from !== panel.ownerDocument.body && !panel.contains(from)) previous.current = from;
    const row = target.closest('[data-status]');
    action.current = row ? {button: target, row, index: rowIndex(panel, row)} : null;
  }

  // Retrying, excluding or automatically removing a row can remove the focused button.
  useLayoutEffect(() => {
    const panel = root.current;
    const focused = action.current;
    if (!panel || !focused) return;
    if (focused.button.isConnected) {
      // Other uploads can finish while the user stays on this row.
      focused.index = rowIndex(panel, focused.row);
      return;
    }
    action.current = null;
    if (!open || panel.ownerDocument.activeElement !== panel.ownerDocument.body) return;
    const rows = panel.querySelectorAll('[data-status]');
    // Retry can leave the same file in the queue. Avoid focusing its Cancel action.
    const sibling = focused.row.isConnected
      ? focused.row.nextElementSibling ?? focused.row.previousElementSibling
      : rows[focused.index] ?? rows[rows.length - 1];
    const button = sibling?.querySelector('button:enabled');
    if (button instanceof HTMLButtonElement) button.focus();
    else trigger.current?.focus({preventScroll: true});
  });

  useLayoutEffect(() => {
    const panel = root.current;
    return () => {
      if (panel?.contains(panel.ownerDocument.activeElement)) previous.current?.focus({preventScroll: true});
    };
  }, []);

  useLayoutEffect(() => {
    const panel = root.current;
    const editor = panel?.closest('.tiptap-editor-root');
    const body = editor?.querySelector(':scope > .tiptap-editor-content-box');
    if (!open || !panel || !body) return;
    // The sticky footer can also move when an auto-height editor scrolls into view.
    const measure = () => {
      const toolbar = editor?.querySelector(':scope > .tiptap-editor-toolbar-frame');
      const top = Math.max(0, body.getBoundingClientRect().top, toolbar?.getBoundingClientRect().bottom ?? 0);
      panel.style.setProperty('--tiptap-upload-space', panel.getBoundingClientRect().bottom - top + 'px');
    };
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(body);
    const win = panel.ownerDocument.defaultView;
    const onScroll = (event: Event) => {
      if (event.target instanceof Node && event.target.contains(panel)) measure();
    };
    win?.addEventListener('resize', measure);
    win?.addEventListener('scroll', onScroll, true);
    return () => {
      observer?.disconnect();
      win?.removeEventListener('resize', measure);
      win?.removeEventListener('scroll', onScroll, true);
    };
  }, [open]);

  useEffect(() => {
    const panel = root.current;
    if (!open || !panel) return;
    const doc = panel.ownerDocument;
    function outside(event: Event) {
      if (!panel?.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      event.stopPropagation();
      close();
    }
    doc.addEventListener('pointerdown', outside, true);
    doc.addEventListener('focusin', outside, true);
    doc.addEventListener('keydown', escape, true);
    return () => {
      doc.removeEventListener('pointerdown', outside, true);
      doc.removeEventListener('focusin', outside, true);
      doc.removeEventListener('keydown', escape, true);
    };
  }, [open, close]);

  return {root, trigger, open, toggle: () => open ? close() : setOpen(true), onFocus};
}
