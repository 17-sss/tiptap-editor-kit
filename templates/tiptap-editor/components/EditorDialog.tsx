import {useEffect, useRef, type ReactNode} from 'react';

import type {Editor} from '@tiptap/core';
import {Dialog} from 'radix-ui';

interface EditorDialogProps {
  open: boolean;
  onClose: () => void;
  editor: Editor | null;
  title: string;
  description?: string;
  portalContainer: HTMLElement | null;
  mobilePresentation?: 'sheet';
  children: ReactNode;
}

export function EditorDialog({open, onClose, editor, title, description, portalContainer, mobilePresentation, children}: EditorDialogProps) {
  const contentRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const viewport = window.visualViewport;
    const content = contentRef.current;
    if (!open || mobilePresentation !== 'sheet' || !viewport || !content) return;

    const updateViewport = () => {
      // The on-screen keyboard can shrink the visual viewport without changing dvh.
      content.style.setProperty('--tiptap-sheet-height', `${viewport.height}px`);
      content.style.setProperty('--tiptap-sheet-bottom', `${Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)}px`);
    };
    updateViewport();
    viewport.addEventListener('resize', updateViewport);
    viewport.addEventListener('scroll', updateViewport);
    return () => {
      viewport.removeEventListener('resize', updateViewport);
      viewport.removeEventListener('scroll', updateViewport);
    };
  }, [open, mobilePresentation, portalContainer]);

  if (!portalContainer) return null;

  return (
    <Dialog.Root open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <Dialog.Portal container={portalContainer}>
        <Dialog.Overlay className="tiptap-editor-dialog-overlay" />
        <Dialog.Content
          ref={contentRef}
          className="tiptap-editor-dialog"
          data-mobile-presentation={mobilePresentation}
          {...(description ? {} : {'aria-describedby': undefined})}
          onOpenAutoFocus={(event) => {
            if (mobilePresentation !== 'sheet' || !window.matchMedia('(max-width: 48rem)').matches) return;
            event.preventDefault();
            titleRef.current?.focus({preventScroll: true});
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            // Radix runs this after unmount. A new focus target already owns the next keystroke.
            const doc = portalContainer.ownerDocument;
            if (doc.activeElement === doc.body && editor && !editor.isDestroyed && editor.isEditable) {
              editor.view.focus();
            }
          }}
        >
          <Dialog.Title ref={titleRef} tabIndex={-1} className="tiptap-editor-dialog-title">{title}</Dialog.Title>
          {description ? <Dialog.Description className="tiptap-editor-dialog-description">{description}</Dialog.Description> : null}
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
