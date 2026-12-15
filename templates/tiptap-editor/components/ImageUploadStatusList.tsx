import {ClearIcon} from '../icons';
import type {TiptapImageUploadItem} from '../types';

interface ImageUploadStatusListProps {
  items: TiptapImageUploadItem[];
  labels: ImageUploadStatusLabels;
  onCancel: (id: string) => void;
  onRetry?: (id: string) => void;
  onDismiss: (id: string) => void;
}

export interface ImageUploadStatusLabels {
  label: string;
  pending: string;
  uploading: string;
  complete: string;
  failed: string;
  cancel: string;
  dismiss: string;
  retry: string;
  exclude: string;
  progress: (fileName: string) => string;
}

export function ImageUploadStatusList({
  items,
  labels,
  onCancel,
  onDismiss,
  onRetry,
}: ImageUploadStatusListProps) {
  if (items.length === 0) return null;

  return (
    <div
      className={uploadStatusListCn}
      role="region"
      aria-label={labels.label}
      aria-live="polite"
    >
      {items.map((item) => {
        const isActive = item.status === 'pending' || item.status === 'uploading';
        const statusLabel = getStatusLabel(item, labels);
        const actionLabel = isActive ? labels.cancel : item.status === 'error' ? labels.exclude : labels.dismiss;

        return (
          <div key={item.id} className={uploadStatusItemCn} data-status={item.status}>
            <div className={uploadStatusBodyCn}>
              <div className={uploadStatusMetaCn}>
                <span className={uploadStatusFileNameCn} title={item.fileName}>
                  {item.fileName}
                </span>
                <span className={uploadStatusTextCn}>{statusLabel}</span>
              </div>
              <div
                className={uploadProgressTrackCn}
                role="progressbar"
                aria-label={labels.progress(item.fileName)}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={item.progress}
              >
                <span className={uploadProgressValueCn} style={{width: `${item.progress}%`}} />
              </div>
            </div>
            {item.retryable && onRetry && (
              <button className="tiptap-editor-upload-status-action tiptap-editor-upload-retry" type="button" aria-label={labels.retry + ' ' + item.fileName} onClick={() => onRetry(item.id)}>
                {labels.retry}
              </button>
            )}
            <button
              type="button"
              className={uploadStatusActionCn}
              aria-label={actionLabel + ' ' + item.fileName}
              title={actionLabel}
              onClick={() => (isActive ? onCancel(item.id) : onDismiss(item.id))}
            >
              <ClearIcon aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

function getStatusLabel(item: TiptapImageUploadItem, labels: ImageUploadStatusLabels) {
  if (item.status === 'pending') return labels.pending;
  if (item.status === 'uploading') return `${labels.uploading} ${item.progress}%`;
  if (item.status === 'success') return labels.complete;
  return item.error || labels.failed;
}

const uploadStatusListCn = 'tiptap-editor-upload-status-list';
const uploadStatusItemCn = 'tiptap-editor-upload-status-item';
const uploadStatusBodyCn = 'tiptap-editor-upload-status-body';
const uploadStatusMetaCn = 'tiptap-editor-upload-status-meta';
const uploadStatusFileNameCn = 'tiptap-editor-upload-status-file-name';
const uploadStatusTextCn = 'tiptap-editor-upload-status-text';
const uploadProgressTrackCn = 'tiptap-editor-upload-progress-track';
const uploadProgressValueCn = 'tiptap-editor-upload-progress-value';
const uploadStatusActionCn = 'tiptap-editor-upload-status-action';
