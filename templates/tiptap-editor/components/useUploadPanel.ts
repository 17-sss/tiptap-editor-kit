import {useCallback, useEffect, useLayoutEffect, useRef, useState, type FocusEvent} from 'react';

export function useUploadPanel() {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const previous = useRef<HTMLElement | null>(null);
  const action = useRef<HTMLElement | null>(null);

  const close = useCallback(() => {
    const panel = root.current;
    if (panel?.contains(panel.ownerDocument.activeElement)) trigger.current?.focus({preventScroll: true});
    setOpen(false);
  }, []);

  function onFocus(event: FocusEvent<HTMLDivElement>) {
    const from = event.relatedTarget;
    if (from instanceof HTMLElement && !event.currentTarget.contains(from)) previous.current = from;
    action.current = event.target;
  }

  // Retrying, excluding or automatically removing a row can remove the focused button.
  useLayoutEffect(() => {
    const panel = root.current;
    if (!panel || !action.current || action.current.isConnected) return;
    action.current = null;
    if (panel.ownerDocument.activeElement === panel.ownerDocument.body) {
      trigger.current?.focus({preventScroll: true});
    }
  });

  useLayoutEffect(() => {
    const panel = root.current;
    return () => {
      if (panel?.contains(panel.ownerDocument.activeElement)) previous.current?.focus({preventScroll: true});
    };
  }, []);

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
