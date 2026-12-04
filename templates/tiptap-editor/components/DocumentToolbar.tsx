import {useEffect} from 'react';
import type {Editor, JSONContent} from '@tiptap/core';
import {DropdownMenu} from 'radix-ui';

import {DOCUMENT_FILE_ACCEPT, type TiptapDocumentFormat} from '../documentFiles';
import {ChevronDownIcon} from '../icons';
import {DocumentOpenIcon, DocumentSaveIcon} from '../icons/DocumentFileIcons';
import {useTiptapTranslation} from '../labels';
import type {TiptapEditorProps} from '../types';
import {EditorDialog} from './EditorDialog';
import {useDocumentActions} from './useDocumentActions';

interface DocumentToolbarProps extends Pick<TiptapEditorProps, 'documentKey' | 'documentName' | 'onSave' | 'onSaveAs'> {
  editor: Editor;
  disabled: boolean;
  openContent: (content: JSONContent) => boolean;
  portalContainer: HTMLElement | null;
}

export function DocumentToolbar({portalContainer, ...options}: DocumentToolbarProps) {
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
      <div className="tiptap-editor-document-bar" role="group" aria-label={labels.label} aria-busy={actions.busy}>
        <button type="button" className="tiptap-editor-document-button" aria-label={labels.open} title={labels.open} disabled={disabled} onClick={actions.open}>
          <DocumentOpenIcon aria-hidden="true" /><span>{labels.open}</span>
        </button>
        <div className="tiptap-editor-document-name">
          <span title={actions.name}>{actions.name}</span>
          {actions.dirty ? <span className="tiptap-editor-document-dirty" role="img" aria-label={labels.unsaved} title={labels.unsaved} /> : null}
        </div>
        <button type="button" className="tiptap-editor-document-button" aria-label={labels.save} title={labels.save} disabled={disabled} onClick={() => actions.requestSave(false)}>
          <DocumentSaveIcon aria-hidden="true" /><span>{labels.save}</span>
        </button>
        <DropdownMenu.Root modal={false}>
          <DropdownMenu.Trigger className="tiptap-editor-document-button" aria-label={labels.more} title={labels.more} disabled={disabled}>
            <ChevronDownIcon aria-hidden="true" />
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal container={portalContainer ?? undefined}>
            <DropdownMenu.Content className="tiptap-editor-dropdown-content" align="end" sideOffset={5}>
              <DropdownMenu.Item className="tiptap-editor-dropdown-item" onSelect={() => actions.requestSave(true)}>
                {labels.saveAs}
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>
      {actions.notice ? (
        <div className="tiptap-editor-document-notice" role={error ? 'alert' : 'status'}>{t('document.' + actions.notice)}</div>
      ) : null}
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
              <button type="submit">{labels.save}</button>
            </div>
          </form>
        ) : null}
      </EditorDialog>
    </>
  );
}
