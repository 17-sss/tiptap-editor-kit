import {DOCUMENT_FILE_TYPES, getDocumentFileFormat, type TiptapDocumentFormat} from './documentFiles';

export interface DocumentFileHandle {
  name: string;
  getFile(): Promise<File>;
  createWritable(): Promise<WritableStream<string> & {write(data: string): Promise<void>}>;
}

const getFilePickerHost = () => window as Window & {
  showOpenFilePicker?: (options: {types: PickerType[]; multiple: false}) => Promise<DocumentFileHandle[]>;
  showSaveFilePicker?: (options: {types: PickerType[]; suggestedName: string}) => Promise<DocumentFileHandle>;
};

type PickerType = {description: string; accept: Record<string, string[]>};

function pickerType(format: TiptapDocumentFormat): PickerType {
  const {mime, extension, accept} = DOCUMENT_FILE_TYPES[format];
  return {description: extension.slice(1).toUpperCase(), accept: {[mime]: [...accept]}};
}

export function pickDocumentFile() {
  const host = getFilePickerHost();
  return host.showOpenFilePicker?.({types: [pickerType('markdown'), pickerType('json'), pickerType('html')], multiple: false});
}

export function pickSaveDocumentFile(fileName: string, format: TiptapDocumentFormat) {
  return getFilePickerHost().showSaveFilePicker?.({types: [pickerType(format)], suggestedName: fileName});
}

export function getDocumentFileStem(name: string) {
  return getDocumentFileFormat(name) ? name.slice(0, name.lastIndexOf('.')) : name;
}

export function makeDocumentFileName(name: string, format: TiptapDocumentFormat, fallback: string) {
  const stem = getDocumentFileStem(name.trim()).replace(/[\\/:*?"<>|]/g, '_').replace(/^\.+|\.+$/g, '');
  return (stem || fallback) + DOCUMENT_FILE_TYPES[format].extension;
}

export async function writeDocumentFile(handle: DocumentFileHandle, source: string) {
  const stream = await handle.createWritable();
  try {
    await stream.write(source);
    await stream.close();
  } catch (error) {
    await stream.abort().catch(() => {});
    throw error;
  }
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
