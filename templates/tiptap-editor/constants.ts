import type {
  TiptapCalloutBorderWidth,
  TiptapCodeBlockLanguage,
  TiptapCustomBlockType,
  TiptapEditorState,
  TiptapHeadingLevel,
  TiptapTextAlign,
} from './types';

export const DEFAULT_TIPTAP_CONTENT =
  '<h1>123</h1><p>텍스트를 선택한 뒤 toolbar 기능을 확인하세요.</p>';
export const DEFAULT_TIPTAP_MIN_HEIGHT = '400px';
export const TIPTAP_UPLOAD_LIMIT = 3;
export const TIPTAP_MAX_IMAGE_FILE_SIZE = 5 * 1024 * 1024;
export const TIPTAP_ACCEPTED_IMAGE_TYPE = 'image/*';
export const TIPTAP_EDITOR_THEME_COOKIE_KEY = 'tiptap-editor-theme';

export const TIPTAP_HEADING_LEVELS: TiptapHeadingLevel[] = [1, 2, 3, 4, 5, 6];
export const TIPTAP_TEXT_ALIGNS: TiptapTextAlign[] = ['left', 'center', 'right', 'justify'];
export const TIPTAP_CUSTOM_BLOCK_TYPES: TiptapCustomBlockType[] = ['callout'];
export const DEFAULT_TIPTAP_CALLOUT_BORDER_WIDTH: TiptapCalloutBorderWidth = '1px';
export const TIPTAP_CALLOUT_BORDER_WIDTH_OPTIONS: {
  label: string;
  value: TiptapCalloutBorderWidth;
}[] = [
  {label: '1px', value: '1px'},
  {label: '2px', value: '2px'},
  {label: '3px', value: '3px'},
  {label: '4px', value: '4px'},
];
export const TIPTAP_CODE_BLOCK_LANGUAGE_OPTIONS: {
  label: string;
  value: TiptapCodeBlockLanguage;
  aliases?: readonly string[];
}[] = [
  {label: 'Plain text', value: 'plaintext', aliases: ['text', 'txt']},
  {label: 'Bash', value: 'bash', aliases: ['sh', 'zsh']},
  {label: 'C++', value: 'cpp', aliases: ['cc', 'c++', 'h++', 'hpp', 'hh', 'hxx', 'cxx']},
  {label: 'CSS', value: 'css'},
  {label: 'HTML', value: 'html', aliases: ['xhtml', 'rss', 'atom', 'xjb', 'xsd', 'xsl', 'plist', 'wsf', 'svg']},
  {label: 'Java', value: 'java', aliases: ['jsp']},
  {label: 'JavaScript', value: 'javascript', aliases: ['js', 'jsx', 'mjs', 'cjs']},
  {label: 'JSON', value: 'json', aliases: ['jsonc', 'json5']},
  {label: 'Markdown', value: 'markdown', aliases: ['md', 'mkdown', 'mkd']},
  {label: 'Mermaid', value: 'mermaid'},
  {label: 'Python', value: 'python', aliases: ['py', 'gyp', 'ipython']},
  {label: 'SQL', value: 'sql'},
  {label: 'TypeScript', value: 'typescript', aliases: ['ts', 'tsx', 'mts', 'cts']},
];

export const emptyTiptapEditorState: TiptapEditorState = {
  headingLevel: null,
  listType: null,
  marks: {
    bold: false,
    italic: false,
    strike: false,
    code: false,
    underline: false,
    highlight: false,
    superscript: false,
    subscript: false,
  },
  textColor: '',
  highlightColor: '',
  codeBlockLanguage: '',
  customBlockType: null,
  calloutBorderColor: '',
  calloutBorderWidth: '',
  calloutBackgroundColor: '',
  alignment: null,
  linkHref: '',
  isTableActive: false,
  isDetailsActive: false,
  canMergeOrSplitCells: false,
  canUndo: false,
  canRedo: false,
  canEdit: false,
  isLoading: true,
  isEmpty: true,
};
