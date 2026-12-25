import {isAllowedUri} from '@tiptap/extension-link';
import type {LinkOptions} from '@tiptap/extension-link';
import type {Editor, JSONContent} from '@tiptap/react';
import {
  TIPTAP_CALLOUT_BORDER_WIDTH_OPTIONS,
  TIPTAP_CODE_BLOCK_LANGUAGE_OPTIONS,
  TIPTAP_CUSTOM_BLOCK_TYPES,
  TIPTAP_EDITOR_THEME_COOKIE_KEY,
  TIPTAP_HEADING_LEVELS,
  TIPTAP_MAX_IMAGE_FILE_SIZE,
  TIPTAP_TEXT_ALIGNS,
  emptyTiptapEditorState,
} from './constants';
import type {
  TiptapCalloutBorderWidth,
  TiptapCodeBlockLanguage,
  TiptapEditorState,
  TiptapEditorTheme,
  TiptapListType,
  TiptapTextAlign,
} from './types';

export function getSystemEditorTheme() {
  if (typeof window === 'undefined' || !window.matchMedia) return 'dark';
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

function isTiptapEditorTheme(theme: unknown): theme is TiptapEditorTheme {
  return theme === 'light' || theme === 'dark';
}

function readCookie(name: string) {
  if (typeof document === 'undefined') return null;
  const encodedName = `${encodeURIComponent(name)}=`;
  const matched = document.cookie
    .split(';')
    .map((value) => value.trim())
    .find((value) => value.startsWith(encodedName));
  return matched ? decodeURIComponent(matched.slice(encodedName.length)) : null;
}

function writeCookie(name: string, value: string, expiresDays: number) {
  if (typeof document === 'undefined') return;
  const expires = new Date(Date.now() + expiresDays * 24 * 60 * 60 * 1000).toUTCString();
  document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}; expires=${expires}; path=/; SameSite=Lax`;
}

export function getStoredTiptapEditorTheme() {
  if (typeof window === 'undefined') return null;
  try {
    const theme = readCookie(TIPTAP_EDITOR_THEME_COOKIE_KEY);
    return isTiptapEditorTheme(theme) ? theme : null;
  } catch {
    return null;
  }
}

export function setStoredTiptapEditorTheme(theme: TiptapEditorTheme) {
  if (typeof window === 'undefined') return;
  try {
    writeCookie(TIPTAP_EDITOR_THEME_COOKIE_KEY, theme, 365);
  } catch {
    // The in-memory preference still works when the host blocks cookies.
  }
}

function toTiptapTextAlign(value: unknown): TiptapTextAlign | null {
  return TIPTAP_TEXT_ALIGNS.includes(value as TiptapTextAlign) ? (value as TiptapTextAlign) : null;
}

function toTiptapCalloutBorderWidth(value: unknown): TiptapCalloutBorderWidth | '' {
  const normalized = String(value ?? '').trim();
  const matched = TIPTAP_CALLOUT_BORDER_WIDTH_OPTIONS.find((option) => option.value === normalized);
  return matched?.value ?? '';
}

export function isTiptapTableActive(editor: Editor) {
  return editor.isActive('table') || editor.isActive('tableCell') || editor.isActive('tableHeader');
}

function getObjectNodeTextAlign(editor: Editor): TiptapTextAlign | null {
  const imageTextAlign = toTiptapTextAlign(editor.getAttributes('image').textAlign);
  if (imageTextAlign) return imageTextAlign;

  return toTiptapTextAlign(editor.getAttributes('table').textAlign);
}

const TIPTAP_EMPTY_STRUCTURAL_CONTENT_NODE_TYPES = new Set([
  'blockquote',
  'bulletList',
  'orderedList',
  'taskList',
  'codeBlock',
  'table',
  'callout',
  'details',
]);

function hasEmptyStructuralContent(editor: Editor) {
  let hasStructuralContent = false;

  editor.state.doc.descendants((node) => {
    if (hasStructuralContent) return false;

    if (TIPTAP_EMPTY_STRUCTURAL_CONTENT_NODE_TYPES.has(node.type.name)) {
      hasStructuralContent = true;
      return false;
    }

    return true;
  });

  return hasStructuralContent;
}

function isTiptapEditorEmpty(editor: Editor) {
  if (!editor.isEmpty) return false;

  return !hasEmptyStructuralContent(editor);
}

export function deriveTiptapEditorState(editor: Editor | null): TiptapEditorState {
  if (!editor) return emptyTiptapEditorState;

  const headingLevel = TIPTAP_HEADING_LEVELS.find((level) => editor.isActive('heading', {level}));
  const alignment =
    getObjectNodeTextAlign(editor) ??
    TIPTAP_TEXT_ALIGNS.find((align) => editor.isActive({textAlign: align}));
  const rawCodeBlockLanguage = (editor.getAttributes('codeBlock').language as string | null) ?? '';
  const codeBlockLanguage = toTiptapCodeBlockLanguage(
    // editor.isActive('codeBlock') && !rawCodeBlockLanguage ? 'plaintext' : rawCodeBlockLanguage,
    rawCodeBlockLanguage,
  );
  const customBlockType = TIPTAP_CUSTOM_BLOCK_TYPES.find((type) => editor.isActive(type)) ?? null;
  const textColor = (editor.getAttributes('textStyle').color as string | undefined) ?? '';
  const highlightColor = (editor.getAttributes('highlight').color as string | undefined) ?? '';
  const calloutAttributes = editor.getAttributes('callout');
  const calloutBorderColor = (calloutAttributes.borderColor as string | undefined) ?? '';
  const calloutBorderWidth = toTiptapCalloutBorderWidth(calloutAttributes.borderWidth);
  const calloutBackgroundColor = (calloutAttributes.backgroundColor as string | undefined) ?? '';
  const listType: TiptapListType | null = editor.isActive('bulletList')
    ? 'bullet'
    : editor.isActive('orderedList')
      ? 'ordered'
      : editor.isActive('taskList')
        ? 'task'
        : null;

  return {
    headingLevel: headingLevel ?? null,
    listType,
    marks: {
      bold: editor.isActive('bold'),
      italic: editor.isActive('italic'),
      strike: editor.isActive('strike'),
      code: editor.isActive('code'),
      underline: editor.isActive('underline'),
      highlight: editor.isActive('highlight'),
      superscript: editor.isActive('superscript'),
      subscript: editor.isActive('subscript'),
    },
    textColor,
    highlightColor,
    codeBlockLanguage,
    customBlockType,
    calloutBorderColor,
    calloutBorderWidth,
    calloutBackgroundColor,
    alignment: alignment ?? null,
    linkHref: (editor.getAttributes('link').href as string | undefined) ?? '',
    isTableActive: isTiptapTableActive(editor),
    isDetailsActive: editor.isActive('details'),
    canMergeOrSplitCells: editor.can().mergeOrSplit?.() ?? false,
    canUndo: editor.can().chain().focus().undo().run(),
    canRedo: editor.can().chain().focus().redo().run(),
    canEdit: editor.isEditable,
    isLoading: false,
    isEmpty: isTiptapEditorEmpty(editor),
  };
}

export function toTiptapCodeBlockLanguage(language?: string | null): TiptapCodeBlockLanguage {
  const normalized = (language ?? '').trim().toLowerCase();
  const matched = TIPTAP_CODE_BLOCK_LANGUAGE_OPTIONS.find(
    (option) => option.value === normalized || option.aliases?.includes(normalized),
  );
  return matched?.value ?? '';
}

export function normalizeTiptapContent(content?: string | JSONContent) {
  return content ?? '';
}

interface TiptapImageUploadValidationMessages {
  invalidType: string;
  maxSize: string;
}

export async function fileToDataUrl(file: File, errorMessage: string, signal: AbortSignal) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error(errorMessage));
    const abort = () => reader.abort();
    reader.onabort = () => reject(signal.reason);
    reader.onloadend = () => signal.removeEventListener('abort', abort);
    signal.addEventListener('abort', abort, {once: true});
    reader.readAsDataURL(file);
  });
}

export function isSafeHref(href: string, protocols?: LinkOptions['protocols']) {
  const trimmed = href.trim();
  if (!trimmed || !isAllowedUri(trimmed, protocols)) return false;
  try {
    const url = new URL(trimmed, 'https://tiptap-editor.invalid/');
    return Boolean(isAllowedUri(url.href, protocols));
  } catch {
    return false;
  }
}

export function canUseLinkHref(editor: Editor | null, href: string) {
  const link = editor?.extensionManager.extensions.find(({name}) => name === 'link');
  if (!link) return false;

  const options = link.options as LinkOptions;
  return isSafeHref(href, options.protocols) && options.isAllowedUri(href.trim(), {
    protocols: options.protocols,
    defaultProtocol: options.defaultProtocol,
    defaultValidate: (url) => isSafeHref(url, options.protocols),
  });
}

export function getImageUploadValidationError(
  file: File,
  messages: TiptapImageUploadValidationMessages,
) {
  if (!file.type.startsWith('image/')) {
    return messages.invalidType;
  }

  if (file.size > TIPTAP_MAX_IMAGE_FILE_SIZE) {
    return messages.maxSize;
  }

  return '';
}

export async function copyTextToClipboard(text: string) {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }

  if (typeof document === 'undefined') return false;

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.top = '-9999px';
  textarea.style.left = '-9999px';
  try {
    document.body.appendChild(textarea);
    textarea.select();
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    textarea.remove();
  }
}
