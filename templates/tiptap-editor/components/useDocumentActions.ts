import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import type {Editor, EditorEvents, JSONContent} from '@tiptap/core';
import {closeHistory} from '@tiptap/pm/history';
import {Selection} from '@tiptap/pm/state';

import {
  DOCUMENT_FILE_TYPES,
  DocumentReadError,
  getDocumentFileFormat,
  MAX_DOCUMENT_FILE_SIZE,
  readDocumentFile,
  serializeDocumentFile,
  type TiptapDocumentFormat,
} from '../documentFiles';
import {
  canPickSaveDocumentFile,
  downloadDocumentFile,
  getDocumentFileStem,
  makeDocumentFileName,
  pickSaveDocumentFile,
  writeDocumentFile,
  type DocumentSaveHandle,
} from '../documentLocalFiles';
import {documentForExport, hasContentChange} from '../extensions/EditorTrailingNode';
import {useTiptapTranslation} from '../labels';
import type {DocumentSaveSnapshots, TiptapEditorProps} from '../types';

type FileLocation = {fileName: string; format: TiptapDocumentFormat; handle?: DocumentSaveHandle};
type SaveForm = {fileStem: string; format: TiptapDocumentFormat; saveAs: boolean};
type OpenCandidate = {location: FileLocation; content: JSONContent};
type DocumentNotice = 'unsupported' | 'oversized' | 'openFailed' | 'saveFailed' | 'saved' | 'downloaded';

export interface DocumentActionsOptions extends Pick<TiptapEditorProps, 'documentKey' | 'documentName' | 'onSave' | 'onSaveAs'> {
  editor: Editor;
  saveSnapshots: {current: DocumentSaveSnapshots};
  disabled: boolean;
  contentUnavailable: boolean;
  saveBlocked: boolean;
  isSaveBlocked: () => boolean;
  untitled: string;
  openContent: (content: JSONContent) => boolean;
}

export function useDocumentActions({editor, disabled, contentUnavailable, saveBlocked, isSaveBlocked, documentKey, documentName, onSave, onSaveAs, untitled, openContent, saveSnapshots}: DocumentActionsOptions) {
  const inputRef = useRef<HTMLInputElement>(null);
  const {t} = useTiptapTranslation();
  const savedDoc = useRef(editor.state.doc);
  const session = useRef(0);
  const inFlight = useRef<false | 'open' | 'save'>(false);
  const editable = useRef(!disabled);
  editable.current = !disabled;
  const [location, setLocation] = useState<FileLocation>();
  const focusBeforeOpen = useRef<Element | null | undefined>(undefined);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<DocumentNotice>();
  const [opening, setOpening] = useState<OpenCandidate>();
  const [saveForm, setSaveForm] = useState<SaveForm>();
  const [savePickerBlocked, setSavePickerBlocked] = useState(false);
  const canChooseLocation = !savePickerBlocked && canPickSaveDocumentFile();
  const name = location?.fileName ?? documentName ?? untitled;
  const preferredFormat = location?.format ?? getDocumentFileFormat(name) ?? 'json';
  const format = preferredFormat === 'markdown' && !editor.markdown ? 'json' : preferredFormat;

  useLayoutEffect(() => {
    if (disabled) {
      if (inFlight.current === 'open') {
        session.current += 1;
        inFlight.current = false;
        setBusy(false);
      }
      setOpening(undefined);
      setSaveForm(undefined);
    }
  }, [disabled]);

  useLayoutEffect(() => {
    if (!saveBlocked) return;
    setSaveForm(undefined);
    setNotice((current) => current === 'saved' || current === 'downloaded' ? undefined : current);
  }, [saveBlocked]);

  useEffect(() => {
    savedDoc.current = editor.state.doc;
    setDirty(false);
  }, [editor, documentKey, contentUnavailable]);

  useEffect(() => {
    inFlight.current = false;
    setLocation(undefined);
    setBusy(false);
    setNotice(undefined);
    setOpening(undefined);
    setSaveForm(undefined);

    const trackDirty = (event: EditorEvents['transaction']) => {
      // Focusing a document first loaded in preview may add a typing paragraph.
      if (!hasContentChange(event)) {
        if (savedDoc.current === event.transaction.before) savedDoc.current = editor.state.doc;
        return;
      }
      // A fresh edit after a clean save starts a new draft. A later restore of
      // the saved revision must still work under the same document key.
      if (savedDoc.current === event.transaction.before) delete saveSnapshots.current.completed;
      const changed = !editor.state.doc.eq(savedDoc.current);
      if (!changed) savedDoc.current = editor.state.doc;
      setDirty(changed);
      if (changed) setNotice((current) => current === 'saved' || current === 'downloaded' ? undefined : current);
    };
    editor.on('transaction', trackDirty);
    return () => {
      session.current += 1;
      saveSnapshots.current = {};
      editor.off('transaction', trackDirty);
    };
  }, [editor, documentKey, saveSnapshots]);

  function canUseFileControls() {
    // A valid local file can recover a failed initial load.
    return editable.current && !editor.isDestroyed && (editor.isEditable || contentUnavailable);
  }

  useEffect(() => {
    // Wait for the first valid file to re-enable editing. A confirmation dialog
    // handles its own focus, and a host field selected during the read keeps it.
    const previous = focusBeforeOpen.current;
    focusBeforeOpen.current = undefined;
    if (previous === undefined || editor.isDestroyed || !editor.isEditable) return;
    const doc = editor.view.dom.ownerDocument;
    if (doc.activeElement === previous || doc.activeElement === doc.body) editor.view.focus();
  }, [editor, location]);

  function acceptOpen(candidate: OpenCandidate, previousFocus?: Element | null) {
    if (!canUseFileControls()) return;
    try {
      if (!openContent(candidate.content)) throw new Error('Could not replace the document.');
      savedDoc.current = editor.state.doc;
      setLocation(candidate.location);
      setDirty(false);
      setOpening(undefined);
      setNotice(undefined);
      const {state, view} = editor;
      view.dispatch(state.tr.setSelection(Selection.atStart(state.doc)).scrollIntoView());
      focusBeforeOpen.current = previousFocus;
    } catch {
      setOpening(undefined);
      setNotice('openFailed');
    }
  }

  async function run(action: (isCurrent: () => boolean) => Promise<void>, failure: 'openFailed' | 'saveFailed') {
    if (!canUseFileControls() || inFlight.current) return;
    const initialSession = session.current;
    const isCurrent = () => session.current === initialSession && !editor.isDestroyed;
    inFlight.current = failure === 'openFailed' ? 'open' : 'save';
    setBusy(true);
    setNotice(undefined);
    try {
      await action(isCurrent);
    } catch (error) {
      if (!isCurrent() || (error instanceof DOMException && error.name === 'AbortError')) return;
      setNotice(error instanceof DocumentReadError ? error.reason : failure);
    } finally {
      if (isCurrent()) {
        inFlight.current = false;
        setBusy(false);
      }
    }
  }

  async function prepareOpen(file: File, isCurrent: () => boolean) {
    const previousFocus = editor.view.dom.ownerDocument.activeElement;
    const next = await readDocumentFile(editor, file);
    if (!isCurrent() || !canUseFileControls()) return;
    const candidate = {location: {fileName: file.name, format: next.format}, content: next.content};
    if (isSaveBlocked() || !editor.state.doc.eq(savedDoc.current)) setOpening(candidate);
    else acceptOpen(candidate, previousFocus);
  }

  function open() {
    if (canUseFileControls() && !inFlight.current) inputRef.current?.click();
  }

  function openFile(file: File) {
    void run((isCurrent) => prepareOpen(file, isCurrent), 'openFailed');
  }

  function save(saveAs: boolean, target: FileLocation, form?: SaveForm) {
    if (contentUnavailable || isSaveBlocked()) return;
    setSaveForm(undefined);
    void run(async (isCurrent) => {
      // Split the undo group at the snapshot, never at asynchronous completion.
      editor.view.dispatch(closeHistory(editor.state.tr));
      const revision = editor.state.doc;
      const handler = saveAs ? onSaveAs : onSave;
      const serialize = (format: TiptapDocumentFormat) => serializeDocumentFile(editor, format, target.fileName, t('table.scrollable'));
      let next = target;
      let downloaded = false;
      if (handler) {
        const doc = documentForExport(revision);
        const data = {
          fileName: target.fileName,
          format: target.format,
          markdown: editor.markdown ? serialize('markdown') : null,
          html: serialize('html'),
          json: doc.toJSON(),
        };
        // A later save can start before React commits the previous result.
        // Document replacement detaches this pair from the new document.
        const snapshots = saveSnapshots.current;
        snapshots.pending = {doc, html: data.html, markdown: data.markdown};
        try {
          await handler(data);
          if (snapshots.pending) snapshots.completed = snapshots.pending;
        } finally {
          delete snapshots.pending;
        }
      } else {
        const source = serialize(target.format);
        // Check UTF-8 bytes before choosing a destination or overwriting a file.
        const file = new File([source], target.fileName, {type: DOCUMENT_FILE_TYPES[target.format].mime + ';charset=utf-8'});
        if (file.size > MAX_DOCUMENT_FILE_SIZE) {
          setNotice('oversized');
          return;
        }
        let handle = target.handle;
        if (form && canChooseLocation) {
          try {
            handle = await pickSaveDocumentFile(target.fileName, target.format);
          } catch (error) {
            if (!(error instanceof DOMException && error.name === 'SecurityError')) throw error;
          }
          if (!isCurrent() || !canUseFileControls()) return;
          if (!handle) {
            setSavePickerBlocked(true);
            setSaveForm(form);
            return;
          }
        }
        if (handle) {
          await writeDocumentFile(handle, source);
          next = {...target, fileName: handle.name, handle};
        } else {
          downloadDocumentFile(file);
          downloaded = true;
        }
      }
      if (!isCurrent()) return;
      savedDoc.current = revision;
      const stillChanged = !editor.state.doc.eq(revision);
      setDirty(stillChanged);
      if (!handler) setLocation(next);
      setNotice(stillChanged || isSaveBlocked() ? undefined : downloaded ? 'downloaded' : 'saved');
    }, 'saveFailed');
  }

  function requestSave(saveAs: boolean) {
    if (contentUnavailable || !canUseFileControls() || editor.view.composing || inFlight.current || isSaveBlocked() || opening || saveForm) return;
    const handler = saveAs ? onSaveAs : onSave;
    if (handler || (!saveAs && location?.handle)) {
      save(saveAs, location ?? {fileName: makeDocumentFileName(name, format, untitled), format});
    } else {
      setSaveForm({fileStem: getDocumentFileStem(name), format, saveAs});
    }
  }

  return {
    inputRef, name, dirty, busy, notice, opening, saveForm, canChooseLocation, open, openFile, requestSave,
    dismissNotice: () => setNotice(undefined),
    confirmOpen: () => { if (opening) acceptOpen(opening); },
    cancelOpen: () => setOpening(undefined),
    setSaveForm,
    confirmSave: () => {
      if (saveForm) save(saveForm.saveAs, {
        fileName: makeDocumentFileName(saveForm.fileStem, saveForm.format, untitled),
        format: saveForm.format,
      }, saveForm);
    },
  };
}
