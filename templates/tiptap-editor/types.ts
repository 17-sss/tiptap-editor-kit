import type {ComponentPropsWithRef, CSSProperties, ReactNode} from 'react';

import type {Editor, EditorContentProps, JSONContent} from '@tiptap/react';
import type {MermaidConfig} from 'mermaid';
import type {TiptapDocumentFormat} from './documentFiles';
import type {TiptapThemeTokens} from './palette';

export type TiptapEditorTheme = 'light' | 'dark';
export interface TiptapThemeDefinition {
  base: TiptapEditorTheme;
  tokens?: TiptapThemeTokens;
}
export interface TiptapThemeOptions {
  value?: string;
  themes?: Record<string, TiptapThemeDefinition>;
  systemThemes?: Partial<Record<TiptapEditorTheme, string>>;
  defaultValue?: TiptapEditorTheme;
  onChange?: (theme: TiptapEditorTheme) => void;
  showToggle?: boolean;
  tokens?: Partial<Record<TiptapEditorTheme, TiptapThemeTokens>>;
}
export type TiptapEditorContentType = 'html' | 'markdown';
export type TiptapEditorLocale = 'ko' | 'en';
export type {TiptapDocumentFormat} from './documentFiles';

export interface TiptapDocumentSaveData {
  fileName: string;
  format: TiptapDocumentFormat;
  markdown: string | null;
  html: string;
  json: JSONContent;
}

export type TiptapDocumentSaveHandler = (data: TiptapDocumentSaveData) => void | Promise<void>;

export interface DocumentSaveSnapshot extends Pick<TiptapDocumentSaveData, 'html' | 'markdown'> {
  doc: Editor['state']['doc'];
}

export interface DocumentSaveSnapshots {
  pending?: DocumentSaveSnapshot;
  completed?: DocumentSaveSnapshot;
  previous?: DocumentSaveSnapshot;
}

export interface TiptapDensityScale {
  fontScale?: number;
  spacingScale?: number;
  componentScale?: number;
}

export type TiptapDensity = number | TiptapDensityScale;
export type TiptapHeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;
export type TiptapListType = 'bullet' | 'ordered' | 'task';
export type TiptapTextAlign = 'left' | 'center' | 'right' | 'justify';
export type TiptapCustomBlockType = 'callout';
export type TiptapCalloutBorderWidth = '1px' | '2px' | '3px' | '4px';
export type TiptapTableAction =
  | 'insertTable'
  | 'addColumnBefore'
  | 'addColumnAfter'
  | 'deleteColumn'
  | 'addRowBefore'
  | 'addRowAfter'
  | 'deleteRow'
  | 'toggleHeaderRow'
  | 'toggleHeaderColumn'
  | 'mergeOrSplit'
  | 'deleteTable';
export type TiptapCodeBlockLanguage =
  | ''
  | 'plaintext'
  | 'bash'
  | 'cpp'
  | 'css'
  | 'html'
  | 'java'
  | 'javascript'
  | 'json'
  | 'markdown'
  | 'mermaid'
  | 'python'
  | 'sql'
  | 'typescript';

type CodeBlockLanguageOptions = {
  /** Defaults to true. Does not restrict copying selected text. */
  showCopyButton?: boolean;
};

export type TiptapMermaidThemeConfig = Pick<
  MermaidConfig,
  'theme' | 'themeVariables' | 'fontFamily' | 'flowchart' | 'sequence' | 'gantt'
>;

export type TiptapMermaidThemes = Partial<Record<TiptapEditorTheme, TiptapMermaidThemeConfig>>;

type LanguageExtras = {
  mermaid: {
    /** In view-only mode, show the diagram without the display menu. */
    preview?: boolean;
    /** Optional Mermaid theme configuration per editor theme (light / dark). */
    themes?: TiptapMermaidThemes;
  };
};

export type TiptapCodeBlockOptions = {
  [L in Exclude<TiptapCodeBlockLanguage, ''>]?: CodeBlockLanguageOptions
    & (L extends keyof LanguageExtras ? LanguageExtras[L] : unknown);
};

export type TiptapMarkType =
  | 'bold'
  | 'italic'
  | 'strike'
  | 'code'
  | 'underline'
  | 'highlight'
  | 'superscript'
  | 'subscript';

export interface TiptapImageUploadState {
  pending: number;
  failed: number;
}

export interface TiptapImageUploadProgressEvent {
  progress: number;
}

export type TiptapImageUploadStatus = 'pending' | 'uploading' | 'success' | 'error';

export interface TiptapImageUploadItem {
  id: string;
  fileName: string;
  progress: number;
  status: TiptapImageUploadStatus;
  hasProgress?: boolean;
  retryable?: boolean;
  error?: string;
}

export type TiptapImageUploadHandler = (
  file: File,
  onProgress?: (event: TiptapImageUploadProgressEvent) => void,
  abortSignal?: AbortSignal,
) => string | Promise<string>;


export interface TiptapEditorLabels {
  placeholder: string;
  toolbar: {
    ariaLabel: string;
    scrollLeft?: string;
    scrollRight?: string;
  };
  document: {
    label: string;
    open: string;
    save: string;
    saveAs: string;
    chooseLocation: string;
    download: string;
    more: string;
    untitled: string;
    unsaved: string;
    saved: string;
    downloaded: string;
    fileName: string;
    format: string;
    discardTitle: string;
    discardDescription: string;
    discard: string;
    unsupported: string;
    oversized: string;
    openFailed: string;
    invalidJSON?: string;
    saveFailed: string;
    dismiss?: string;
    dropFailed: string;
    dropChanged: string;
    markdownLoss: string;
  };
  groups: {
    history: string;
    blockFormatting: string;
    marks: string;
    scriptMarks: string;
    alignment: string;
    insert: string;
    theme: string;
  };
  history: {
    undo: string;
    redo: string;
  };
  theme: {
    switchToLight: string;
    switchToDark: string;
  };
  blocks: {
    paragraph: string;
    heading: string;
    list: string;
    headingLevel: string;
    blockquote: string;
    details?: string;
    codeBlock: string;
    codeLanguage: string;
    horizontalRule: string;
  };
  lists: {
    bullet: string;
    ordered: string;
    task: string;
  };
  marks: {
    bold: string;
    italic: string;
    strike: string;
    code: string;
    inlineCode: string;
    underline: string;
    textColor: string;
    textColorInput: string;
    clearTextColor: string;
    unsetTextColor: string;
    highlight: string;
    highlightInput: string;
    clearHighlight: string;
    unsetHighlight: string;
    superscript: string;
    subscript: string;
    link: string;
  };
  link: {
    label: string;
    url: string;
    open: string;
    apply: string;
    remove: string;
    back: string;
  };
  align: {
    left: string;
    center: string;
    right: string;
    justify: string;
  };
  table: Record<TiptapTableAction | 'insert' | 'label', string> & {scrollable?: string};
  image: {label: string};
  dialog: {cancel: string; apply: string};
  math: {
    insertMenu: string;
    edit: string;
    insert: string;
    latex: string;
    mode: string;
    inline: string;
    block: string;
    preview: string;
    invalid: string;
  };
  markdown: {
    invalidContent: string;
  };
  insert: {
    addImage: string;
    uploadingImage: string;
    horizontalRule: string;
  };
  imageUpload: {
    label: string;
    pending: string;
    uploading: string;
    processing?: string;
    complete: string;
    failed: string;
    cancel: string;
    dismiss: string;
    retry?: string;
    exclude?: string;
    progress: string;
  };
  customBlocks: {
    callout: string;
    calloutBorderColor: string;
    calloutBorderColorShort: string;
    calloutBackgroundColor: string;
    calloutBackgroundColorShort: string;
    calloutBorderWidth: string;
    calloutBorderWidthShort: string;
    unsetCallout: string;
  };
  callout: {
    label: string;
    borderColor: string;
    borderColorCompact: string;
    backgroundColor: string;
    backgroundColorCompact: string;
    borderWidth: string;
    borderWidthCompact: string;
    unset: string;
  };
  details?: {
    label: string;
    summaryPlaceholder: string;
    defaultOpen: string;
    defaultClosed: string;
    unset: string;
  };
  codeBlock: {
    copy: string;
    copied: string;
    failed: string;
    copyMermaid: string;
  };
  codeLanguages: Record<Exclude<TiptapCodeBlockLanguage, ''>, string>;
  mermaid: {
    errorTitle: string;
    emptyPreview: string;
  };
  errors: {
    imageUploadMaxCount: string;
    imageFileOnly: string;
    imageMaxFileSize: string;
    imageReadFailed: string;
    imageUploadFailed: string;
    imagePositionLost?: string;
  };
}

type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends Record<string, unknown> ? DeepPartial<T[K]> : T[K];
};

export type TiptapEditorLabelOverrides = DeepPartial<TiptapEditorLabels>;

export interface TiptapEditorChangePayload {
  editor: Editor;
  html: string;
  json: JSONContent;
}

export interface TiptapEditorProps extends Omit<
  ComponentPropsWithRef<'div'>,
  'content' | 'onChange'
> {
  content?: string | JSONContent;
  contentType?: TiptapEditorContentType;
  documentKey?: string | number;
  documentToolbar?: boolean;
  saveShortcut?: boolean;
  documentName?: string;
  onSave?: TiptapDocumentSaveHandler;
  onSaveAs?: TiptapDocumentSaveHandler;
  editor?: Editor | null;
  editable?: boolean;
  viewOnly?: boolean;
  codeBlockOptions?: TiptapCodeBlockOptions;
  autofocus?: boolean | 'start' | 'end' | 'all' | number;
  placeholder?: string;
  minHeight?: string;
  locale?: TiptapEditorLocale;
  theme?: TiptapEditorTheme;
  themeOptions?: TiptapThemeOptions;
  defaultTheme?: TiptapEditorTheme;
  onThemeChange?: (theme: TiptapEditorTheme) => void;
  onChange?: (payload: TiptapEditorChangePayload) => void;
  onImageUpload?: TiptapImageUploadHandler;
  imageUploadLimit?: number;
  onImageUploadStateChange?: (state: TiptapImageUploadState) => void;
  editorContentProps?: Omit<EditorContentProps, 'editor'>;
  contentClassName?: string;
  contentStyle?: CSSProperties;
  disableDefaultMargin?: boolean;
  experimentalStyle?: boolean;
  density?: TiptapDensity;
  labels?: TiptapEditorLabelOverrides;
}

export interface TiptapEditorMarkState extends Record<TiptapMarkType, boolean> {}

export interface TiptapEditorState {
  headingLevel: TiptapHeadingLevel | null;
  listType: TiptapListType | null;
  marks: TiptapEditorMarkState;
  textColor: string;
  highlightColor: string;
  codeBlockLanguage: TiptapCodeBlockLanguage;
  customBlockType: TiptapCustomBlockType | null;
  calloutBorderColor: string;
  calloutBorderWidth: TiptapCalloutBorderWidth | '';
  calloutBackgroundColor: string;
  alignment: TiptapTextAlign | null;
  linkHref: string;
  isTableActive: boolean;
  isDetailsActive: boolean;
  canMergeOrSplitCells: boolean;
  canUndo: boolean;
  canRedo: boolean;
  canEdit: boolean;
  isLoading: boolean;
  isEmpty: boolean;
}

export interface ToolbarButtonItem {
  key: string;
  label: string;
  icon: ReactNode;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

export interface ToolbarMenuItem {
  key: string;
  label: string;
  icon?: ReactNode;
  active?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}
