import type {ReactNode} from 'react';

import {Dialog} from 'radix-ui';

interface EditorDialogProps {
  open: boolean;
  onClose: () => void;
  restoreFocus: () => void;
  title: string;
  portalContainer: HTMLElement | null;
  children: ReactNode;
}

export function EditorDialog({open, onClose, restoreFocus, title, portalContainer, children}: EditorDialogProps) {
  if (!portalContainer) return null;

  return (
    <Dialog.Root open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <Dialog.Portal container={portalContainer}>
        <Dialog.Overlay className="tiptap-editor-dialog-overlay" />
        <Dialog.Content
          className="tiptap-editor-dialog"
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            restoreFocus();
          }}
        >
          <Dialog.Title className="tiptap-editor-dialog-title">{title}</Dialog.Title>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
