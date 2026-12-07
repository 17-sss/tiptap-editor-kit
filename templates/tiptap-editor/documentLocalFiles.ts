import {DOCUMENT_FILE_TYPES, getDocumentFileFormat, type TiptapDocumentFormat} from './documentFiles';

export interface DocumentSaveHandle {
  name: string;
  createWritable(): Promise<WritableStream<string> & {write(data: string): Promise<void>}>;
}

const getSavePickerHost = () => window as Window & {
  showSaveFilePicker?: (options: {
    types: {description: string; accept: Record<string, string[]>}[];
    suggestedName: string;
    excludeAcceptAllOption: boolean;
  }) => Promise<DocumentSaveHandle>;
};

export function canPickSaveDocumentFile() {
  return typeof window !== 'undefined' && typeof getSavePickerHost().showSaveFilePicker === 'function';
}

export function pickSaveDocumentFile(fileName: string, format: TiptapDocumentFormat) {
  const {mime, extension, accept} = DOCUMENT_FILE_TYPES[format];
  return getSavePickerHost().showSaveFilePicker?.({
    types: [{description: extension.slice(1).toUpperCase(), accept: {[mime]: [...accept]}}],
    suggestedName: fileName,
    excludeAcceptAllOption: true,
  });
}

export async function writeDocumentFile(handle: DocumentSaveHandle, source: string) {
  const stream = await handle.createWritable();
  try {
    await stream.write(source);
    await stream.close();
  } catch (error) {
    await stream.abort().catch(() => {});
    throw error;
  }
}

export function getDocumentFileStem(name: string) {
  return getDocumentFileFormat(name) ? name.slice(0, name.lastIndexOf('.')) : name;
}

export function makeDocumentFileName(name: string, format: TiptapDocumentFormat, fallback: string) {
  const stem = getDocumentFileStem(name.trim()).replace(/[\\/:*?"<>|]/g, '_').replace(/^\.+|\.+$/g, '');
  return (stem || fallback) + DOCUMENT_FILE_TYPES[format].extension;
}

export function downloadDocumentFile(fileName: string, format: TiptapDocumentFormat, source: string) {
  const blob = new Blob([source], {type: DOCUMENT_FILE_TYPES[format].mime + ';charset=utf-8'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
