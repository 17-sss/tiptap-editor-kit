import {useId} from 'react';

import {CheckIcon, ChevronDownIcon, ClearIcon, ImagePlusIcon} from '../icons';
import type {TiptapEditorLabels, TiptapImageUploadItem} from '../types';
import {useUploadPanel} from './useUploadPanel';

interface ImageUploadStatusListProps {
  items: TiptapImageUploadItem[];
  labels: ImageUploadStatusLabels;
  onCancel: (id: string) => void;
  onRetry?: (id: string) => void;
  onDismiss: (id: string) => void;
}

type ImageUploadStatusLabels = Required<Omit<TiptapEditorLabels['imageUpload'], 'progress'>> & {
  progress: (fileName: string) => string;
};

export function ImageUploadStatusList({items, labels, ...actions}: ImageUploadStatusListProps) {
  const id = useId();
  const {root, trigger, open, toggle, onFocus} = useUploadPanel();
  const remaining = items.filter((item) => item.status !== 'success');
  const complete = items.length - remaining.length;
  const failed = remaining.filter((item) => item.status === 'error').length;
  const active = remaining.find((item) => item.status === 'uploading');
  const status = active
    ? active.progress === 100 ? labels.processing : labels.uploading
    : failed ? labels.label : remaining.length ? labels.pending : labels.complete;

  return (
    <div className="tiptap-editor-upload-overlay">
      <div
        ref={root}
        className="tiptap-editor-upload-controls"
        onFocus={onFocus}
        onMouseDown={(event) => {
          // Pointer interaction should not steal the editing selection.
          if ((event.target as Element).closest('button')) event.preventDefault();
        }}
      >
        <button
          ref={trigger}
          type="button"
          className="tiptap-editor-upload-trigger"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          title={labels.label}
          onClick={toggle}
        >
          {complete === items.length ? <CheckIcon aria-hidden="true" /> : <ImagePlusIcon aria-hidden="true" />}
          <span aria-live="polite" aria-atomic="true">
            <span>{status} {complete} / {items.length}</span>
            {failed > 0 && <span className="tiptap-editor-upload-failed">{labels.failed} {failed}</span>}
          </span>
          <ChevronDownIcon aria-hidden="true" />
        </button>
        {open && (
          <div id={id} className="tiptap-editor-upload-status-list" role="region" aria-label={labels.label}>
            <div className="tiptap-editor-upload-heading">
              <strong>{labels.label}</strong>
              <span>{complete} / {items.length}</span>
            </div>
            {(remaining.length ? remaining : items).map((item) => (
              <UploadRow key={item.id} item={item} labels={labels} {...actions} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function UploadRow({item, labels, onCancel, onDismiss, onRetry}: Omit<ImageUploadStatusListProps, 'items'> & {
  item: TiptapImageUploadItem;
}) {
  const active = item.status === 'pending' || item.status === 'uploading';
  const action = active ? labels.cancel : item.status === 'error' ? labels.exclude : labels.dismiss;
  const transferring = item.status === 'uploading' && item.progress < 100;
  return (
    <div className="tiptap-editor-upload-status-item" data-status={item.status}>
      <div className="tiptap-editor-upload-status-body">
        <span className="tiptap-editor-upload-status-file-name" title={item.fileName}>{item.fileName}</span>
        <span className="tiptap-editor-upload-status-text">{statusLabel(item, labels)}</span>
        {transferring && (
          <div
            className="tiptap-editor-upload-progress-track"
            role="progressbar"
            aria-label={labels.progress(item.fileName)}
            aria-valuenow={item.hasProgress ? item.progress : undefined}
          >
            {item.hasProgress && <span className="tiptap-editor-upload-progress-value" style={{width: item.progress + '%'}} />}
          </div>
        )}
      </div>
      {item.retryable && onRetry && (
        <button
          type="button"
          className="tiptap-editor-upload-status-action tiptap-editor-upload-retry"
          aria-label={labels.retry + ' ' + item.fileName}
          onClick={() => onRetry(item.id)}
        >
          {labels.retry}
        </button>
      )}
      <button
        type="button"
        className="tiptap-editor-upload-status-action"
        aria-label={action + ' ' + item.fileName}
        title={action}
        onClick={() => (active ? onCancel(item.id) : onDismiss(item.id))}
      >
        {item.status === 'error' ? labels.exclude : <ClearIcon aria-hidden="true" />}
      </button>
    </div>
  );
}

function statusLabel(item: TiptapImageUploadItem, labels: ImageUploadStatusLabels) {
  if (item.status === 'pending') return labels.pending;
  if (item.status === 'success') return labels.complete;
  if (item.status === 'error') return item.error || labels.failed;
  if (item.progress === 100) return labels.processing;
  return item.hasProgress ? labels.uploading + ' ' + item.progress + '%' : labels.uploading;
}
