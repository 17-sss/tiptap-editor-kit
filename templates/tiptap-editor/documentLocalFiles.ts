import {DOCUMENT_FILE_TYPES, getDocumentFileFormat, type TiptapDocumentFormat} from './documentFiles';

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
