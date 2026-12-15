import {useEffect, type ReactNode} from 'react';
import type {Editor, JSONContent} from '@tiptap/core';

import {getDocumentFileAccept, type TiptapDocumentFormat} from '../documentFiles';
import {ClearIcon} from '../icons';
import {DocumentOpenIcon, DocumentSaveAsIcon, DocumentSaveIcon} from '../icons/DocumentFileIcons';
import {useTiptapTranslation} from '../labels';
import type {TiptapEditorProps} from '../types';
import {EditorDialog} from './EditorDialog';
import {ToolbarButton} from './ToolbarButton';
import {useDocumentActions} from './useDocumentActions';

interface DocumentToolbarProps extends Pick<TiptapEditorProps, 'documentKey' | 'documentName' | 'onSave' | 'onSaveAs'> {
  editor: Editor;
  hidden: boolean;
  showControls: boolean;
  saveShortcut: boolean;
  saveBlocked: boolean;
  isSaveBlocked: () => boolean;
  disabled: boolean;
  openContent: (content: JSONContent) => boolean;
  portalContainer: HTMLElement | null;
  children: (controls?: ReactNode, notice?: ReactNode) => ReactNode;
}

export function DocumentToolbar({portalContainer, children, hidden, showControls, ...options}: DocumentToolbarProps) {
  const {labels: {document: labels, dialog}, t} = useTiptapTranslation();
  const actions = useDocumentActions({...options, untitled: labels.untitled});
  const markdownEnabled = Boolean(options.editor.markdown);
  const disabled = options.disabled || actions.busy;
  const saveDisabled = disabled || options.saveBlocked;
  const error = actions.notice === 'openFailed' || actions.notice === 'saveFailed' || actions.notice === 'unsupported' || actions.notice === 'oversized';
  const restoreFocus = () => options.editor.commands.focus();

  useEffect(() => {
    if (options.disabled || !options.saveShortcut) return;
    const dom = options.editor.view.dom;
    const handleSaveShortcut = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's') return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) actions.requestSave(event.shiftKey);
    };
    // Resolve Save as before the editor's Mod-Shift-s mark shortcut.
    dom.addEventListener('keydown', handleSaveShortcut, true);
    return () => dom.removeEventListener('keydown', handleSaveShortcut, true);
  }, [actions, options.disabled, options.saveShortcut, options.editor]);

  if (hidden) return null;
  if (!showControls) return children();

  return (
    <>
      <input
        hidden
        type="file"
        accept={getDocumentFileAccept(markdownEnabled)}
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
          <ToolbarButton label={labels.save} icon={<DocumentSaveIcon aria-hidden="true" />} disabled={saveDisabled} onClick={() => actions.requestSave(false)} />
          <ToolbarButton
            label={labels.saveAs}
            icon={<DocumentSaveAsIcon aria-hidden="true" />}
            disabled={saveDisabled}
            onClick={() => actions.requestSave(true)}
          />
          <div className="tiptap-editor-document-name">
            <span title={actions.name}>{actions.name}</span>
            {actions.dirty || options.saveBlocked ? <span className="tiptap-editor-document-dirty" role="img" aria-label={labels.unsaved} title={labels.unsaved} /> : null}
          </div>
        </div>,
        actions.notice && (
          <div className="tiptap-editor-document-notice" role={error ? 'alert' : 'status'}>
            {t('document.' + actions.notice)}
            <ToolbarButton
              icon={<ClearIcon aria-hidden="true" />}
              label={t('document.dismiss')}
              onClick={(event) => {
                if (event.currentTarget.matches(':focus')) options.editor.view.dom.focus({preventScroll: true});
                actions.dismissNotice();
              }}
            />
          </div>
        ),
      )}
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
        mobilePresentation="sheet"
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
                {markdownEnabled ? <option value="markdown">Markdown (.md)</option> : null}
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
