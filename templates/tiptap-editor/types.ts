import type { HTMLAttributes } from 'react';
import type { Editor, JSONContent } from '@tiptap/react';

export type TiptapEditorTheme = 'light' | 'dark';

export interface TiptapEditorChangePayload {
  editor: Editor;
  html: string;
  json: JSONContent;
}

export type TiptapImageUploadHandler = (file: File) => string | Promise<string>;

export interface TiptapEditorLabels {
  placeholder: string;
  undo: string;
  redo: string;
  paragraph: string;
  heading: string;
  bold: string;
  italic: string;
  strike: string;
  code: string;
  blockquote: string;
  bulletList: string;
  orderedList: string;
  taskList: string;
  textColor: string;
  clearTextColor: string;
  highlight: string;
  clearHighlight: string;
  link: string;
  linkUrl: string;
  applyLink: string;
  removeLink: string;
  image: string;
  table: string;
  callout: string;
  horizontalRule: string;
  alignLeft: string;
  alignCenter: string;
  alignRight: string;
  alignJustify: string;
  subscript: string;
  superscript: string;
  themeLight: string;
  themeDark: string;
  imageUploadFailed: string;
}

export interface TiptapEditorProps extends Omit<HTMLAttributes<HTMLDivElement>, 'content' | 'onChange'> {
  content?: string | JSONContent;
  editable?: boolean;
  autofocus?: boolean | 'start' | 'end' | 'all' | number;
  placeholder?: string;
  minHeight?: string;
  theme?: TiptapEditorTheme;
  defaultTheme?: TiptapEditorTheme;
  onThemeChange?: (theme: TiptapEditorTheme) => void;
  onChange?: (payload: TiptapEditorChangePayload) => void;
  onImageUpload?: TiptapImageUploadHandler;
  labels?: Partial<TiptapEditorLabels>;
}
