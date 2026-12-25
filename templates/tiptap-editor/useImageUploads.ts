import {useCallback, useLayoutEffect, useRef, useState, type ChangeEvent} from 'react';
import type {Editor, EditorEvents} from '@tiptap/core';

import {fileToDataUrl, getImageUploadValidationError} from './functions';
import {insertUploadedImage, mapImagePosition, resetImageUploadsMeta} from './imageUploadPositions';
import type {TiptapEditorProps, TiptapImageUploadItem} from './types';

export interface ImageUploadOptions extends Pick<TiptapEditorProps, 'onImageUploadStateChange'> {
  limit: number;
  errors: {
    imageUploadMaxCount: string;
    imageFileOnly: string;
    imageMaxFileSize: string;
    imageReadFailed: string;
    imageUploadFailed: string;
    imagePositionLost: string;
  };
}

type UploadOptions = ImageUploadOptions & Pick<TiptapEditorProps, 'documentKey' | 'onImageUpload'>;

interface Upload {
  item: TiptapImageUploadItem;
  order: number;
  file?: File;
  position?: number;
}

function createUploadQueue(editor: Editor, options: () => UploadOptions, render: (items: TiptapImageUploadItem[]) => void) {
  const entries = new Map<string, Upload>();
  const queue: Upload[] = [];
  let active: {entry: Upload; controller: AbortController} | undefined;
  let order = 0;
  let picker: number | null | 'cancelled' | undefined;
  let completionTimer: ReturnType<typeof setTimeout> | undefined;

  function publish() {
    const items = Array.from(entries.values(), ({item}) => item);
    // Keep completed files in the count through slow transfers and retries.
    // release() has already dropped their file and insertion position.
    clearTimeout(completionTimer);
    completionTimer = undefined;
    if (items.length && items.every(({status}) => status === 'success')) {
      completionTimer = setTimeout(() => {
        completionTimer = undefined;
        entries.clear();
        render([]);
      }, 1600);
    }
    render(items);
  }

  function release(entry: Upload) {
    entry.file = undefined;
    entry.position = undefined;
    const index = queue.indexOf(entry);
    if (index !== -1) queue.splice(index, 1);
    if (active?.entry === entry) {
      const {controller} = active;
      active = undefined;
      controller.abort();
    }
  }

  function remove(id: string) {
    const entry = entries.get(id);
    if (!entry) return;
    entries.delete(id);
    release(entry);
    publish();
    void processNext();
  }

  function fail(entry: Upload, error: string, retryable = false) {
    if (!retryable) release(entry);
    entry.item = {...entry.item, status: 'error', error, retryable};
  }

  function trackPositions({transaction, appendedTransactions}: EditorEvents['transaction']) {
    const allTransactions = [transaction, ...appendedTransactions];
    if (allTransactions.some((tr) => tr.getMeta(resetImageUploadsMeta))) {
      reset();
      publish();
      return;
    }
    if (!entries.size && typeof picker !== 'number') return;
    let lost = false;
    for (const tr of allTransactions) {
      if (!tr.docChanged) continue;
      if (typeof picker === 'number') picker = mapImagePosition(tr, picker, order + 1);
      for (const entry of entries.values()) {
        if (entry.position === undefined) continue;
        const mapped = mapImagePosition(tr, entry.position, entry.order);
        if (mapped === null) {
          fail(entry, options().errors.imagePositionLost);
          lost = true;
        } else {
          entry.position = mapped;
        }
      }
    }
    if (lost) {
      publish();
      void processNext();
    }
  }

  async function processNext() {
    if (active || editor.isDestroyed) return;
    const entry = queue.shift();
    if (!entry?.file) return;
    const controller = new AbortController();
    const {signal} = controller;
    active = {entry, controller};
    const {onImageUpload, errors} = options();
    entry.item = {...entry.item, status: 'uploading'};
    publish();
    const report = ({progress}: {progress: number}) => {
      if (active?.controller !== controller || !Number.isFinite(progress)) return;
      entry.item = {...entry.item, hasProgress: true, progress: Math.min(100, Math.max(0, Math.floor(progress)))};
      publish();
    };
    try {
      const src = onImageUpload
        ? await onImageUpload(entry.file, report, signal)
        : await fileToDataUrl(entry.file, errors.imageReadFailed, signal);
      if (signal.aborted || editor.isDestroyed || entry.position === undefined) return;
      const inserted = src && insertUploadedImage(editor, entry.order, entry.position, src, entry.item.fileName);
      if (signal.aborted) return;
      active = undefined;
      if (!inserted) {
        fail(entry, errors.imageUploadFailed);
      } else {
        release(entry);
        entry.item = {...entry.item, status: 'success', progress: 100};
      }
    } catch (error) {
      if (signal.aborted || editor.isDestroyed) return;
      active = undefined;
      const permanent = error instanceof Error && 'retryable' in error && error.retryable === false;
      const message = error instanceof Error && error.message ? error.message : errors.imageUploadFailed;
      fail(entry, message, !!onImageUpload && !permanent);
    } finally {
      if (!signal.aborted && !editor.isDestroyed) {
        publish();
        void processNext();
      }
    }
  }

  function retry(id: string) {
    const entry = entries.get(id);
    if (!editor.isEditable || !entry?.item.retryable || !entry.file) return;
    entry.item = {id, fileName: entry.file.name, progress: 0, status: 'pending'};
    queue.push(entry);
    publish();
    void processNext();
  }

  function add(files: FileList | null, position: number | null = editor.state.selection.to) {
    if (!files?.length || !editor.isEditable || editor.isDestroyed) return;
    // A new batch can start while the previous completion notice is visible.
    if (completionTimer !== undefined) entries.clear();
    const {errors, limit} = options();
    let accepted = 0;
    for (const file of Array.from(files)) {
      const id = 'image-upload-' + ++order;
      const item: TiptapImageUploadItem = {id, fileName: file.name, progress: 0, status: 'pending'};
      const entry: Upload = {order, item};
      entries.set(id, entry);
      const validation = getImageUploadValidationError(file, {
        invalidType: errors.imageFileOnly,
        maxSize: errors.imageMaxFileSize,
      });
      if (validation) fail(entry, validation);
      else if (accepted >= limit) fail(entry, errors.imageUploadMaxCount);
      else if (position === null) fail(entry, errors.imagePositionLost);
      else if (!editor.schema.nodes.image) fail(entry, errors.imageUploadFailed);
      else {
        accepted++;
        entry.position = position;
        entry.file = file;
        queue.push(entry);
      }
    }
    publish();
    void processNext();
  }

  function reset() {
    clearTimeout(completionTimer);
    completionTimer = undefined;
    if (picker !== undefined) picker = 'cancelled';
    queue.length = 0;
    entries.forEach(release);
    entries.clear();
  }

  editor.on('transaction', trackPositions);
  return {
    id: Symbol(), add, retry, remove, reset,
    isSaveBlocked: () => Array.from(entries.values()).some(({item}) => item.status !== 'success'),
    startPicker() { picker = editor.state.selection.to; },
    cancelPicker() { picker = undefined; },
    finishPicker(files: FileList | null) {
      const position = picker;
      picker = undefined;
      if (position !== 'cancelled') add(files, position);
    },
    dispose() {
      editor.off('transaction', trackPositions);
      reset();
    },
  };
}

export function useImageUploads(editor: Editor | null, options: UploadOptions) {
  const [items, setItems] = useState<TiptapImageUploadItem[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const queue = useRef<ReturnType<typeof createUploadQueue> | null>(null);
  const pickerOwner = useRef<symbol | undefined>(undefined);
  const current = useRef(options);
  useLayoutEffect(() => { current.current = options; });

  const reset = useCallback(() => {
    queue.current?.reset();
    setItems((previous) => previous.length ? [] : previous);
  }, []);

  useLayoutEffect(() => {
    if (!editor) return;
    const uploads = createUploadQueue(editor, () => current.current, setItems);
    queue.current = uploads;
    editor.on('destroy', reset);
    const input = fileInputRef.current;
    input?.addEventListener('cancel', uploads.cancelPicker);
    return () => {
      input?.removeEventListener('cancel', uploads.cancelPicker);
      editor.off('destroy', reset);
      uploads.dispose();
      queue.current = null;
    };
  }, [editor, reset]);

  useLayoutEffect(reset, [reset, editor, options.documentKey]);

  const pending = items.filter(({status}) => status === 'pending' || status === 'uploading').length;
  const failed = items.filter(({status}) => status === 'error').length;
  const observing = !!options.onImageUploadStateChange;
  const blockedOwner = useRef<UploadOptions['onImageUploadStateChange']>(undefined);
  useLayoutEffect(() => () => {
    // Release the callback belonging to the outgoing document before reporting for the new one.
    blockedOwner.current?.({pending: 0, failed: 0});
    blockedOwner.current = undefined;
  }, [editor, options.documentKey, observing]);
  useLayoutEffect(() => {
    const notify = current.current.onImageUploadStateChange;
    if (pending + failed && !queue.current?.isSaveBlocked()) return;
    blockedOwner.current = pending + failed ? notify : undefined;
    notify?.({pending, failed});
  }, [pending, failed, observing, editor, options.documentKey]);

  return {
    items, fileInputRef, reset, pending, failed,
    // Recheck the queue for shortcuts fired before the next React commit.
    isSaveBlocked: () => queue.current?.isSaveBlocked() ?? false,
    openImagePicker() {
      if (!editor?.isEditable) return;
      pickerOwner.current = queue.current?.id;
      queue.current?.startPicker();
      fileInputRef.current?.click();
    },
    handleImageInputChange(event: ChangeEvent<HTMLInputElement>) {
      const owner = pickerOwner.current;
      pickerOwner.current = undefined;
      if (!owner || owner === queue.current?.id) queue.current?.finishPicker(event.currentTarget.files);
      event.currentTarget.value = '';
    },
    handleImageFiles(files: FileList, point?: {left: number; top: number}) {
      if (!files.length) return false;
      if (editor?.isEditable) queue.current?.add(files, point ? editor.view.posAtCoords(point)?.pos ?? null : undefined);
      return true;
    },
    remove: (id: string) => queue.current?.remove(id),
    retry: (id: string) => queue.current?.retry(id),
  };
}
