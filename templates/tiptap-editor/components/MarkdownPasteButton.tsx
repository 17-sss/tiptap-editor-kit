import {useEffect, useState, type FormEvent} from 'react';

import type {Editor} from '@tiptap/core';

import {ClipboardPasteIcon} from '../icons/ClipboardPasteIcon';
import {useTiptapTranslation} from '../labels';
import {insertMarkdownBlocks, MAX_MARKDOWN_IMPORT_SIZE, parseMarkdownDocument} from '../markdown';
import type {TiptapEditorProps} from '../types';
import {EditorDialog} from './EditorDialog';
import {ToolbarButton} from './ToolbarButton';

type PasteTarget = Pick<Editor['state'], 'doc' | 'selection'>;
type PasteError = 'invalidContent' | 'documentChanged' | 'oversizedPaste';

interface MarkdownPasteButtonProps {
  editor: Editor | null;
  disabled: boolean;
  documentKey: TiptapEditorProps['documentKey'];
  portalContainer: HTMLElement | null;
}

export function MarkdownPasteButton({editor, disabled, documentKey, portalContainer}: MarkdownPasteButtonProps) {
  const {t} = useTiptapTranslation();
  const [target, setTarget] = useState<PasteTarget>();
  const [source, setSource] = useState('');
  const [error, setError] = useState<PasteError>();

  useEffect(() => { setTarget(undefined); }, [editor, documentKey, disabled]);

  function open() {
    if (!editor?.isEditable || editor.isDestroyed || editor.state.selection.$from.parent.type.spec.code) return;
    const {doc, selection} = editor.state;
    setSource('');
    setError(undefined);
    setTarget({doc, selection});
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || !target || disabled || !editor.isEditable || editor.isDestroyed || !source.trim()) return;
    if (editor.state.doc !== target.doc || !editor.state.selection.eq(target.selection)) {
      setError('documentChanged');
      return;
    }
    if (source.length > MAX_MARKDOWN_IMPORT_SIZE) {
      setError('oversizedPaste');
      return;
    }

    try {
      if (insertMarkdownBlocks(editor, parseMarkdownDocument(editor, source).content)) {
        setTarget(undefined);
        return;
      }
    } catch {
      // Keep the source available in the dialog so it can be corrected.
    }
    setError('invalidContent');
  }

  const label = t('markdown.paste');
  return (
    <>
      <ToolbarButton label={label} icon={<ClipboardPasteIcon aria-hidden="true" />} disabled={disabled || !editor?.markdown} onClick={open} />
      <EditorDialog
        title={label}
        open={Boolean(target)}
        onClose={() => setTarget(undefined)}
        restoreFocus={() => editor?.commands.focus()}
        portalContainer={portalContainer}
      >
        <form className="tiptap-editor-dialog-form" onSubmit={submit}>
          <textarea
            aria-label={t('markdown.source')}
            value={source}
            onChange={(event) => { setSource(event.target.value); setError(undefined); }}
            rows={8}
          />
          {error ? <p role="alert">{t('markdown.' + error)}</p> : null}
          <div className="tiptap-editor-dialog-actions">
            <button type="button" onClick={() => setTarget(undefined)}>{t('dialog.cancel')}</button>
            <button type="submit" disabled={!source.trim()}>{t('dialog.apply')}</button>
          </div>
        </form>
      </EditorDialog>
    </>
  );
}
