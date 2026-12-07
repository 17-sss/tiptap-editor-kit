import {useEffect, type ReactNode} from 'react';
import type {Editor, JSONContent} from '@tiptap/core';
import {DropdownMenu} from 'radix-ui';

import {DOCUMENT_FILE_ACCEPT, type TiptapDocumentFormat} from '../documentFiles';
import {DocumentOpenIcon, DocumentSaveAsIcon, DocumentSaveIcon, EllipsisIcon} from '../icons/DocumentFileIcons';
import {useTiptapTranslation} from '../labels';
import type {TiptapEditorProps} from '../types';
import {EditorDialog} from './EditorDialog';
import {ToolbarButton} from './ToolbarButton';
import {useDocumentActions} from './useDocumentActions';

interface DocumentToolbarProps extends Pick<TiptapEditorProps, 'documentKey' | 'documentName' | 'onSave' | 'onSaveAs'> {
  editor: Editor;
  disabled: boolean;
  openContent: (content: JSONContent) => boolean;
  portalContainer: HTMLElement | null;
  children: (controls: ReactNode) => ReactNode;
}

export function DocumentToolbar({portalContainer, children, ...options}: DocumentToolbarProps) {
  const {labels: {document: labels, dialog}, t} = useTiptapTranslation();
  const actions = useDocumentActions({...options, untitled: labels.untitled});
  const disabled = options.disabled || actions.busy;
  const error = actions.notice === 'openFailed' || actions.notice === 'saveFailed' || actions.notice === 'unsupported' || actions.notice === 'oversized';
  const restoreFocus = () => options.editor.commands.focus();

  useEffect(() => {
    const dom = options.editor.view.dom;
    const handleSaveShortcut = (event: KeyboardEvent) => {
      if (disabled || event.defaultPrevented || event.altKey || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's') return;
      event.preventDefault();
      actions.requestSave(event.shiftKey);
    };
    dom.addEventListener('keydown', handleSaveShortcut);
    return () => dom.removeEventListener('keydown', handleSaveShortcut);
  }, [actions, disabled, options.editor]);

  return (
    <>
      <input
        hidden
        type="file"
        accept={DOCUMENT_FILE_ACCEPT}
        ref={actions.inputRef}
        aria-label={labels.open}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) actions.openFile(file);
        }}
      />
      {children(
        <div className="tiptap-editor-toolbar-group tiptap-editor-document-controls" role="group" aria-label={labels.label} aria-busy={actions.busy}>
          <ToolbarButton label={labels.open} icon={<DocumentOpenIcon aria-hidden="true" />} disabled={disabled} onClick={actions.open} />
          <ToolbarButton label={labels.save} icon={<DocumentSaveIcon aria-hidden="true" />} disabled={disabled} onClick={() => actions.requestSave(false)} />
          <ToolbarButton
            className="tiptap-editor-document-save-as"
            label={labels.saveAs}
            icon={<DocumentSaveAsIcon aria-hidden="true" />}
            disabled={disabled}
            onClick={() => actions.requestSave(true)}
          />
          <DropdownMenu.Root modal={false}>
            <DropdownMenu.Trigger className="tiptap-editor-toolbar-button tiptap-editor-document-more" aria-label={labels.more} title={labels.more} disabled={disabled}>
              <EllipsisIcon aria-hidden="true" />
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal container={portalContainer ?? undefined}>
              <DropdownMenu.Content className="tiptap-editor-dropdown-content" align="start" sideOffset={6}>
                <DropdownMenu.Label className="tiptap-editor-document-menu-name">{actions.name}</DropdownMenu.Label>
                <DropdownMenu.Item className="tiptap-editor-dropdown-item" onSelect={() => actions.requestSave(true)}>
                  {labels.saveAs}
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
          <div className="tiptap-editor-document-name">
            <span title={actions.name}>{actions.name}</span>
            {actions.dirty ? <span className="tiptap-editor-document-dirty" role="img" aria-label={labels.unsaved} title={labels.unsaved} /> : null}
          </div>
        </div>,
      )}
      {actions.notice ? (
        <div className="tiptap-editor-document-notice" role={error ? 'alert' : 'status'}>{t('document.' + actions.notice)}</div>
      ) : null}
      <EditorDialog
        title={labels.discardTitle}
        description={labels.discardDescription}
        open={Boolean(actions.opening) && !options.disabled}
        onClose={actions.cancelOpen}
        restoreFocus={restoreFocus}
        portalContainer={portalContainer}
      >
        <div className="tiptap-editor-dialog-form">
          <div className="tiptap-editor-dialog-actions">
            <button type="button" onClick={actions.cancelOpen}>{dialog.cancel}</button>
            <button type="button" onClick={actions.confirmOpen}>{labels.discard}</button>
          </div>
        </div>
      </EditorDialog>
      <EditorDialog
        title={actions.saveForm?.saveAs ? labels.saveAs : labels.save}
        open={Boolean(actions.saveForm) && !options.disabled}
        onClose={() => actions.setSaveForm(undefined)}
        restoreFocus={restoreFocus}
        portalContainer={portalContainer}
      >
        {actions.saveForm ? (
          <form className="tiptap-editor-dialog-form tiptap-editor-document-form" onSubmit={(event) => { event.preventDefault(); actions.confirmSave(); }}>
            <label>
              {labels.fileName}
              <input value={actions.saveForm.fileStem} required onChange={(event) => {
                const fileStem = event.target.value;
                actions.setSaveForm((current) => current && {...current, fileStem});
              }} />
            </label>
            <label>
              {labels.format}
              <select value={actions.saveForm.format} onChange={(event) => {
                const format = event.target.value as TiptapDocumentFormat;
                actions.setSaveForm((current) => current && {...current, format});
              }}>
                <option value="markdown">Markdown (.md)</option>
                <option value="json">Tiptap JSON (.json)</option>
                <option value="html">HTML (.html)</option>
              </select>
            </label>
            {actions.saveForm.format === 'markdown' ? <p className="tiptap-editor-dialog-description">{labels.markdownLoss}</p> : null}
            <div className="tiptap-editor-dialog-actions">
              <button type="button" onClick={() => actions.setSaveForm(undefined)}>{dialog.cancel}</button>
              <button type="submit">{actions.canChooseLocation ? labels.chooseLocation : labels.download}</button>
            </div>
          </form>
        ) : null}
      </EditorDialog>
    </>
  );
}
