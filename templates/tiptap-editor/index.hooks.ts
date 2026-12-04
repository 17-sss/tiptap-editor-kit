import {useCallback, useEffect, useRef, useState} from 'react';
import type {CSSProperties} from 'react';

import type {EditorEvents, JSONContent} from '@tiptap/core';
import {Highlight} from '@tiptap/extension-highlight';
import {HorizontalRule} from '@tiptap/extension-horizontal-rule';
import {Link} from '@tiptap/extension-link';
import {TaskItem, TaskList} from '@tiptap/extension-list';
import {Subscript} from '@tiptap/extension-subscript';
import {Superscript} from '@tiptap/extension-superscript';
import {TableKit} from '@tiptap/extension-table';
import {TextAlign} from '@tiptap/extension-text-align';
import {Color, TextStyle} from '@tiptap/extension-text-style';
import {Typography} from '@tiptap/extension-typography';
import {Selection} from '@tiptap/extensions';
import {history} from '@tiptap/pm/history';
import {NodeSelection} from '@tiptap/pm/state';
import {CellSelection} from '@tiptap/pm/tables';
import {liftTarget} from '@tiptap/pm/transform';
import {useEditor, useEditorState, type Editor} from '@tiptap/react';
import {StarterKit} from '@tiptap/starter-kit';

import {emptyTiptapEditorState, TIPTAP_UPLOAD_LIMIT} from './constants';
import {ActiveTableDecoration} from './extensions/ActiveTableDecoration';
import {AlignableImage} from './extensions/AlignableImage';
import {AlignableTableView} from './extensions/AlignableTableView';
import {Callout, TIPTAP_CALLOUT_NODE_NAME} from './extensions/Callout';
import {CodeBlockWithCopy} from './extensions/CodeBlockWithCopy';
import {EditorBlockMath, EditorInlineMath} from './extensions/EditorMath';
import {EditorMarkdown} from './extensions/EditorMarkdown';
import {PasteMarkdown} from './extensions/PasteMarkdown';
import {
  canUseLinkHref,
  deriveTiptapEditorState,
  fileToDataUrl,
  getImageUploadValidationError,
  getStoredTiptapEditorTheme,
  getSystemEditorTheme,
  isSafeHref,
  isTiptapTableActive,
  normalizeTiptapContent,
  setStoredTiptapEditorTheme,
  toTiptapCodeBlockLanguage,
} from './functions';
import {tiptapEditorLowlight} from './lowlight';
import {parseMarkdownDocument} from './markdown';
import type {
  TiptapCalloutBorderWidth,
  TiptapCodeBlockLanguage,
  TiptapCustomBlockType,
  TiptapEditorMobileView,
  TiptapEditorContentType,
  TiptapEditorProps,
  TiptapEditorState,
  TiptapEditorTheme,
  TiptapHeadingLevel,
  TiptapImageUploadItem,
  TiptapListType,
  TiptapMarkType,
  TiptapTableAction,
  TiptapTextAlign,
} from './types';

const FLOATING_THEME_BUTTON_OFFSET = 8;
const FALLBACK_FLOATING_THEME_BUTTON_SIZE = 32;

export function useFixedInEditorArea(enabled: boolean) {
  const rootRef = useRef<HTMLDivElement>(null);
  const floatingElementRef = useRef<HTMLDivElement>(null);
  const [floatingStyle, setFloatingStyle] = useState<CSSProperties>({visibility: 'hidden'});

  useEffect(() => {
    if (!enabled) {
      setFloatingStyle({visibility: 'hidden'});
      return;
    }
    if (typeof window === 'undefined') return;

    let animationFrame = 0;

    const updateFloatingStyle = () => {
      const rootElement = rootRef.current;
      const floatingElement = floatingElementRef.current;
      if (!rootElement || !floatingElement) return;

      const rootRect = rootElement.getBoundingClientRect();
      const floatingRect = floatingElement.getBoundingClientRect();
      const floatingHeight = floatingRect.height || FALLBACK_FLOATING_THEME_BUTTON_SIZE;
      const floatingWidth = floatingRect.width || FALLBACK_FLOATING_THEME_BUTTON_SIZE;
      const maxTop = Math.max(
        rootRect.bottom - floatingHeight - FLOATING_THEME_BUTTON_OFFSET,
        FLOATING_THEME_BUTTON_OFFSET,
      );
      const top = Math.min(
        Math.max(rootRect.top + FLOATING_THEME_BUTTON_OFFSET, FLOATING_THEME_BUTTON_OFFSET),
        maxTop,
      );
      const maxRight = Math.max(
        window.innerWidth - rootRect.left - floatingWidth - FLOATING_THEME_BUTTON_OFFSET,
        FLOATING_THEME_BUTTON_OFFSET,
      );
      const right = Math.min(
        Math.max(
          window.innerWidth - rootRect.right + FLOATING_THEME_BUTTON_OFFSET,
          FLOATING_THEME_BUTTON_OFFSET,
        ),
        maxRight,
      );
      const isVisible = rootRect.bottom > 0 && rootRect.top < window.innerHeight;

      setFloatingStyle((prevStyle) => {
        if (
          prevStyle.top === top &&
          prevStyle.right === right &&
          prevStyle.visibility === (isVisible ? 'visible' : 'hidden')
        ) {
          return prevStyle;
        }

        return {top, right, visibility: isVisible ? 'visible' : 'hidden'};
      });
    };

    const requestFloatingStyleUpdate = () => {
      if (animationFrame) return;
      animationFrame = window.requestAnimationFrame(() => {
        animationFrame = 0;
        updateFloatingStyle();
      });
    };

    updateFloatingStyle();
    window.addEventListener('scroll', requestFloatingStyleUpdate, true);
    window.addEventListener('resize', requestFloatingStyleUpdate);

    const resizeObserver =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(requestFloatingStyleUpdate);
    if (resizeObserver) {
      if (rootRef.current) resizeObserver.observe(rootRef.current);
      if (floatingElementRef.current) resizeObserver.observe(floatingElementRef.current);
    }

    return () => {
      window.removeEventListener('scroll', requestFloatingStyleUpdate, true);
      window.removeEventListener('resize', requestFloatingStyleUpdate);
      resizeObserver?.disconnect();
      if (animationFrame) window.cancelAnimationFrame(animationFrame);
    };
  }, [enabled]);

  return {rootRef, floatingElementRef, floatingStyle};
}

type TiptapSelectionRange = {from: number; to: number} & (
  | {type: 'node'; nodeType: string}
  | {type: 'cell'; anchorCell: number; headCell: number}
  | {type: 'text'}
);

interface TiptapEditorErrorMessages {
  imageUploadMaxCount: string;
  imageFileOnly: string;
  imageMaxFileSize: string;
  imageReadFailed: string;
  imageUploadFailed: string;
}

function getCurrentSelectionRange(editor: Editor): TiptapSelectionRange {
  const {selection} = editor.state;
  const {from, to} = selection;

  if (selection instanceof NodeSelection) {
    return {from, to, type: 'node', nodeType: selection.node.type.name};
  }
  if (selection instanceof CellSelection) {
    return {from, to, type: 'cell', anchorCell: selection.$anchorCell.pos, headCell: selection.$headCell.pos};
  }

  return {from, to, type: 'text'};
}

function isSelectionRangeInDocument(
  editor: Editor,
  selection: TiptapSelectionRange | null,
): selection is TiptapSelectionRange {
  if (!selection) return false;

  const maxPosition = editor.state.doc.content.size;
  return selection.from >= 0 && selection.to >= selection.from && selection.to <= maxPosition;
}

function restoreEditorSelection(editor: Editor, selection: TiptapSelectionRange | null) {
  const command = editor.chain().focus();
  if (!isSelectionRangeInDocument(editor, selection)) return command;

  if (selection.type === 'node') return command.setNodeSelection(selection.from);
  if (selection.type === 'cell') {
    return command.setCellSelection({anchorCell: selection.anchorCell, headCell: selection.headCell});
  }

  return command.setTextSelection({from: selection.from, to: selection.to});
}

function getActiveNodeContentRange(editor: Editor, nodeName: string) {
  const {selection} = editor.state;

  if (selection instanceof NodeSelection && selection.node.type.name === nodeName) {
    return {from: selection.from + 1, to: selection.to - 1};
  }

  const {$from} = selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    if ($from.node(depth).type.name !== nodeName) continue;

    return {from: $from.start(depth), to: $from.end(depth)};
  }

  return null;
}

function liftActiveNode(editor: Editor, nodeName: string) {
  const contentRange = getActiveNodeContentRange(editor, nodeName);
  if (!contentRange) return false;

  const {$from, $to} = {
    $from: editor.state.doc.resolve(contentRange.from),
    $to: editor.state.doc.resolve(contentRange.to),
  };
  const nodeRange = $from.blockRange($to);
  const targetDepth = nodeRange ? liftTarget(nodeRange) : null;

  if (!nodeRange || targetDepth === null) return false;

  editor.view.dispatch(editor.state.tr.lift(nodeRange, targetDepth).scrollIntoView());
  return true;
}

function getContentSyncKey(content: TiptapEditorProps['content'], contentType: TiptapEditorContentType = 'html') {
  const value = normalizeTiptapContent(content);
  return JSON.stringify([typeof value === 'string' ? contentType : 'json', value]);
}

function getEditorContentSyncKeys(editor: Editor) {
  return new Set([getContentSyncKey(editor.getHTML()), getContentSyncKey(editor.getJSON())]);
}

const historyPluginKey = history().spec.key;

function resetEditorHistory(editor: Editor) {
  const {state} = editor;
  const {plugins} = state;
  // Removing and restoring the history plugin clears only its state.
  const withoutHistory = state.reconfigure({
    plugins: plugins.filter((plugin) => plugin.spec.key !== historyPluginKey),
  });
  editor.view.updateState(withoutHistory.reconfigure({plugins}));
}

const tiptapEditorExtensions = [
  StarterKit.configure({
    codeBlock: false,
    horizontalRule: false,
    link: false,
  }),

  CodeBlockWithCopy.configure({
    lowlight: tiptapEditorLowlight,
    defaultLanguage: 'plaintext',
    enableTabIndentation: true,
    tabSize: 2,
  }),

  Link.configure({
    openOnClick: true,
    autolink: true,
    linkOnPaste: true,
    isAllowedUri: (url, {protocols}) => isSafeHref(url, protocols),
    HTMLAttributes: {
      target: '_blank',
      rel: 'noopener noreferrer nofollow',
    },
  }),

  TextStyle,
  Color.configure({types: [TextStyle.name]}),
  HorizontalRule,
  TextAlign.configure({types: ['heading', 'paragraph', 'image', 'table']}),
  TaskList,
  TaskItem.configure({nested: true}),
  Highlight.configure({multicolor: true}),
  AlignableImage.configure({
    allowBase64: true,
    resize: {
      enabled: true,
      directions: ['top-left', 'top-right', 'bottom-left', 'bottom-right'],
      minWidth: 48,
      minHeight: 48,
      alwaysPreserveAspectRatio: true,
    },
  }),
  Typography,
  Superscript,
  Subscript,
  Selection,

  TableKit.configure({
    table: {
      resizable: true,
      View: AlignableTableView,
    },
  }),

  ActiveTableDecoration,
  Callout,
  EditorInlineMath,
  EditorBlockMath,
  EditorMarkdown,
  PasteMarkdown,
];

const tiptapEditorProps = {
  attributes: {
    autocomplete: 'off',
    autocorrect: 'off',
    autocapitalize: 'off',
    'aria-label': 'Rich text editor content area',
  },
};

interface UseTiptapEditorProps extends Pick<
  TiptapEditorProps,
  | 'content'
  | 'contentType'
  | 'documentKey'
  | 'editor'
  | 'editable'
  | 'autofocus'
  | 'theme'
  | 'defaultTheme'
  | 'onThemeChange'
  | 'onChange'
  | 'onImageUpload'
> {
  errorMessages: TiptapEditorErrorMessages;
}

interface QueuedImageUpload {
  id: string;
  file: File;
}

export function useTiptapEditor({
  content,
  contentType = 'html',
  documentKey,
  editor: externalEditor,
  editable = true,
  autofocus = false,
  theme,
  defaultTheme,
  onThemeChange,
  onChange,
  onImageUpload,
  errorMessages,
}: UseTiptapEditorProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isMarkdownContent = contentType === 'markdown' && typeof content === 'string';
  const lastSelectionRef = useRef<TiptapSelectionRange | null>(null);
  const lastExternalContentKeyRef = useRef(isMarkdownContent ? null : getContentSyncKey(content, contentType));
  const lastDocumentKeyRef = useRef(documentKey);
  const onChangeRef = useRef(onChange);
  const imageUploadIdRef = useRef(0);
  const imageUploadQueueRef = useRef<QueuedImageUpload[]>([]);
  const imageUploadRunRef = useRef<symbol | null>(null);
  const imageUploadControllersRef = useRef(new Map<string, AbortController>());
  const imageUploadDismissTimersRef = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const cancelledImageUploadIdsRef = useRef(new Set<string>());
  const imageUploadMountedRef = useRef(true);

  onChangeRef.current = onChange;

  const internalEditor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: false,
    injectCSS: false,
    // PasteMarkdown owns formatting shortcuts; keep URL detection on paste.
    enablePasteRules: [Link],
    autofocus,
    editable,
    extensions: tiptapEditorExtensions,
    content: isMarkdownContent ? '' : normalizeTiptapContent(content),
    editorProps: tiptapEditorProps,
  });

  const editor = externalEditor ?? internalEditor;

  const editorState = useEditorState({
    editor,
    selector: ({editor: currentEditor}): TiptapEditorState =>
      deriveTiptapEditorState(currentEditor ?? null),
  });

  const [mobileView, setMobileView] = useState<TiptapEditorMobileView>('main');
  const [isMobile, setIsMobile] = useState(false);
  const [linkInputValue, setLinkInputValue] = useState('');
  const [imageUploads, setImageUploads] = useState<TiptapImageUploadItem[]>([]);
  const [uploadError, setUploadError] = useState('');
  const [markdownContentError, setMarkdownContentError] = useState(false);
  const [portalContainer, setPortalContainer] = useState<HTMLDivElement | null>(null);
  const [linkSelection, setLinkSelection] = useState<TiptapSelectionRange | null>(null);
  const [uncontrolledTheme, setUncontrolledTheme] = useState<TiptapEditorTheme>(
    () => theme ?? getStoredTiptapEditorTheme() ?? defaultTheme ?? getSystemEditorTheme(),
  );

  const resolvedTheme = theme ?? uncontrolledTheme;
  const resolvedEditorState = editorState ?? emptyTiptapEditorState;
  const canOpenLink = canUseLinkHref(editor, linkInputValue);
  const uploading = imageUploads.some(
    (item) => item.status === 'pending' || item.status === 'uploading',
  );

  const runCommand = useCallback(
    (command: (editor: Editor) => void) => {
      if (!editor || !editor.isEditable) return;
      command(editor);
      lastSelectionRef.current = getCurrentSelectionRange(editor);
    },
    [editor],
  );

  const rememberSelection = useCallback(() => {
    if (!editor) return;
    lastSelectionRef.current = getCurrentSelectionRange(editor);
  }, [editor]);

  const focusEditor = useCallback(() => {
    editor?.chain().focus().run();
  }, [editor]);

  const undo = useCallback(() => {
    runCommand((editor) => editor.chain().focus().undo().run());
  }, [runCommand]);

  const redo = useCallback(() => {
    runCommand((editor) => editor.chain().focus().redo().run());
  }, [runCommand]);

  const setParagraph = useCallback(() => {
    runCommand((editor) =>
      restoreEditorSelection(editor, lastSelectionRef.current).setParagraph().run(),
    );
  }, [runCommand]);

  const toggleHeading = useCallback(
    (level: TiptapHeadingLevel) => {
      runCommand((editor) =>
        restoreEditorSelection(editor, lastSelectionRef.current).setHeading({level}).run(),
      );
    },
    [runCommand],
  );

  const toggleList = useCallback(
    (type: TiptapListType) => {
      runCommand((editor) => {
        if (type === 'bullet') {
          restoreEditorSelection(editor, lastSelectionRef.current).toggleBulletList().run();
          return;
        }
        if (type === 'ordered') {
          restoreEditorSelection(editor, lastSelectionRef.current).toggleOrderedList().run();
          return;
        }
        restoreEditorSelection(editor, lastSelectionRef.current).toggleTaskList().run();
      });
    },
    [runCommand],
  );

  const toggleBlockquote = useCallback(() => {
    runCommand((editor) =>
      restoreEditorSelection(editor, lastSelectionRef.current).toggleBlockquote().run(),
    );
  }, [runCommand]);

  const toggleCodeBlock = useCallback(() => {
    runCommand((editor) =>
      restoreEditorSelection(editor, lastSelectionRef.current).toggleCodeBlock().run(),
    );
  }, [runCommand]);

  const setCodeBlockLanguage = useCallback(
    (language: TiptapCodeBlockLanguage) => {
      runCommand((editor) => {
        const normalizedLanguage = toTiptapCodeBlockLanguage(language);
        const attributes = {language: normalizedLanguage};
        const command = restoreEditorSelection(editor, lastSelectionRef.current);

        if (editor.isActive('codeBlock')) {
          command.updateAttributes('codeBlock', attributes).run();
          return;
        }

        command.setCodeBlock(attributes).run();
      });
    },
    [runCommand],
  );

  const insertHorizontalRule = useCallback(() => {
    runCommand((editor) =>
      restoreEditorSelection(editor, lastSelectionRef.current).setHorizontalRule().run(),
    );
  }, [runCommand]);

  const toggleCustomBlock = useCallback(
    (type: TiptapCustomBlockType) => {
      runCommand((editor) => {
        const command = restoreEditorSelection(editor, lastSelectionRef.current);

        if (editor.isActive(type)) {
          command.lift(type).run();
          return;
        }

        command.wrapIn(type).run();
      });
    },
    [runCommand],
  );

  const setCalloutBorderColor = useCallback(
    (borderColor: string) => {
      runCommand((editor) => {
        const command = restoreEditorSelection(editor, lastSelectionRef.current);

        if (editor.isActive('callout')) {
          command.updateAttributes('callout', {borderColor}).run();
          return;
        }

        command.wrapIn('callout', {borderColor}).run();
      });
    },
    [runCommand],
  );

  const setCalloutBorderWidth = useCallback(
    (borderWidth: TiptapCalloutBorderWidth) => {
      runCommand((editor) => {
        const command = restoreEditorSelection(editor, lastSelectionRef.current);

        if (editor.isActive('callout')) {
          command.updateAttributes('callout', {borderWidth}).run();
          return;
        }

        command.wrapIn('callout', {borderWidth}).run();
      });
    },
    [runCommand],
  );

  const setCalloutBackgroundColor = useCallback(
    (backgroundColor: string) => {
      runCommand((editor) => {
        const command = restoreEditorSelection(editor, lastSelectionRef.current);

        if (editor.isActive('callout')) {
          command.updateAttributes('callout', {backgroundColor}).run();
          return;
        }

        command.wrapIn('callout', {backgroundColor}).run();
      });
    },
    [runCommand],
  );

  const unsetCallout = useCallback(() => {
    runCommand((editor) => {
      restoreEditorSelection(editor, lastSelectionRef.current).run();
      if (!editor.isActive(TIPTAP_CALLOUT_NODE_NAME)) return;

      liftActiveNode(editor, TIPTAP_CALLOUT_NODE_NAME);
    });
  }, [runCommand]);

  const runTableAction = useCallback(
    (action: TiptapTableAction) => {
      runCommand((editor) => {
        const command = restoreEditorSelection(editor, lastSelectionRef.current);

        if (action !== 'insertTable' && !isTiptapTableActive(editor)) return;

        if (action === 'insertTable') {
          command.insertTable({rows: 3, cols: 3, withHeaderRow: true}).run();
          return;
        }

        if (action === 'addColumnBefore') {
          command.addColumnBefore().run();
          return;
        }

        if (action === 'addColumnAfter') {
          command.addColumnAfter().run();
          return;
        }

        if (action === 'deleteColumn') {
          command.deleteColumn().run();
          return;
        }

        if (action === 'addRowBefore') {
          command.addRowBefore().run();
          return;
        }

        if (action === 'addRowAfter') {
          command.addRowAfter().run();
          return;
        }

        if (action === 'deleteRow') {
          command.deleteRow().run();
          return;
        }

        if (action === 'toggleHeaderRow') {
          command.toggleHeaderRow().run();
          return;
        }

        if (action === 'toggleHeaderColumn') {
          command.toggleHeaderColumn().run();
          return;
        }

        if (action === 'mergeOrSplit') {
          command.mergeOrSplit().run();
          return;
        }

        command.deleteTable().run();
      });
    },
    [runCommand],
  );

  const toggleMark = useCallback(
    (type: TiptapMarkType) => {
      runCommand((editor) => {
        if (type === 'bold')
          restoreEditorSelection(editor, lastSelectionRef.current).toggleBold().run();
        if (type === 'italic')
          restoreEditorSelection(editor, lastSelectionRef.current).toggleItalic().run();
        if (type === 'strike')
          restoreEditorSelection(editor, lastSelectionRef.current).toggleStrike().run();
        if (type === 'code')
          restoreEditorSelection(editor, lastSelectionRef.current).toggleCode().run();
        if (type === 'underline')
          restoreEditorSelection(editor, lastSelectionRef.current).toggleUnderline().run();
        if (type === 'superscript')
          restoreEditorSelection(editor, lastSelectionRef.current).toggleSuperscript().run();
        if (type === 'subscript')
          restoreEditorSelection(editor, lastSelectionRef.current).toggleSubscript().run();
      });
    },
    [runCommand],
  );

  const setHighlight = useCallback(
    (color: string) => {
      runCommand((editor) =>
        restoreEditorSelection(editor, lastSelectionRef.current).setHighlight({color}).run(),
      );
    },
    [runCommand],
  );

  const unsetHighlight = useCallback(() => {
    runCommand((editor) =>
      restoreEditorSelection(editor, lastSelectionRef.current).unsetHighlight().run(),
    );
  }, [runCommand]);

  const setTextColor = useCallback(
    (color: string) => {
      runCommand((editor) =>
        restoreEditorSelection(editor, lastSelectionRef.current).setColor(color).run(),
      );
    },
    [runCommand],
  );

  const unsetTextColor = useCallback(() => {
    runCommand((editor) =>
      restoreEditorSelection(editor, lastSelectionRef.current).unsetColor().run(),
    );
  }, [runCommand]);

  const setTextAlign = useCallback(
    (align: TiptapTextAlign) => {
      runCommand((editor) => {
        const selection = lastSelectionRef.current;
        const command = restoreEditorSelection(editor, selection);
        const isImageSelection = selection?.type === 'node' && selection.nodeType === 'image';
        const isTableSelection = selection?.type === 'node' && selection.nodeType === 'table';

        if (isImageSelection || editor.isActive('image')) {
          command.updateAttributes('image', {textAlign: align});
          if (isImageSelection) command.setNodeSelection(selection.from);
          command.run();
          return;
        }

        if (isTableSelection || editor.isActive('table')) {
          command.updateAttributes('table', {textAlign: align});
          if (isTableSelection) command.setNodeSelection(selection.from);
          command.run();
          return;
        }

        command.setTextAlign(align).run();
      });
    },
    [runCommand],
  );

  const openLinkEditor = useCallback(() => {
    if (editor) {
      setLinkSelection(getCurrentSelectionRange(editor));
    }
    setLinkInputValue(resolvedEditorState.linkHref);
    setMobileView('link');
  }, [editor, resolvedEditorState.linkHref]);

  const applyLink = useCallback(() => {
    runCommand((editor) => {
      const href = linkInputValue.trim();
      if (href && !canUseLinkHref(editor, href)) return;
      const command = restoreEditorSelection(editor, linkSelection);
      if (!href) {
        command.extendMarkRange('link').unsetLink().run();
        setLinkSelection(null);
        return;
      }
      if (!command.extendMarkRange('link').setLink({href}).run()) return;
      setLinkSelection(null);
      setMobileView('main');
    });
  }, [linkInputValue, linkSelection, runCommand]);

  const openLink = useCallback(() => {
    const href = linkInputValue.trim();
    if (typeof window === 'undefined' || !canUseLinkHref(editor, href)) return;

    const openedWindow = window.open(href, '_blank', 'noopener,noreferrer');
    if (openedWindow) openedWindow.opener = null;
  }, [editor, linkInputValue]);

  const unsetLink = useCallback(() => {
    runCommand((editor) => {
      restoreEditorSelection(editor, linkSelection).extendMarkRange('link').unsetLink().run();
    });
    setLinkSelection(null);
    setLinkInputValue('');
    setMobileView('main');
  }, [linkSelection, runCommand]);

  const setTheme = useCallback(
    (nextTheme: TiptapEditorTheme) => {
      if (!theme) setUncontrolledTheme(nextTheme);
      setStoredTiptapEditorTheme(nextTheme);
      onThemeChange?.(nextTheme);
    },
    [onThemeChange, theme],
  );

  const toggleTheme = useCallback(() => {
    setTheme(resolvedTheme === 'dark' ? 'light' : 'dark');
  }, [resolvedTheme, setTheme]);

  const openImagePicker = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const updateImageUpload = useCallback(
    (id: string, update: Partial<TiptapImageUploadItem>) => {
      if (!imageUploadMountedRef.current) return;
      setImageUploads((items) =>
        items.map((item) => (item.id === id ? {...item, ...update, id: item.id} : item)),
      );
    },
    [],
  );

  const dismissImageUpload = useCallback((id: string) => {
    const timer = imageUploadDismissTimersRef.current.get(id);
    if (timer) clearTimeout(timer);
    imageUploadDismissTimersRef.current.delete(id);
    if (!imageUploadMountedRef.current) return;
    setImageUploads((items) => items.filter((item) => item.id !== id));
  }, []);

  const cancelImageUpload = useCallback(
    (id: string) => {
      cancelledImageUploadIdsRef.current.add(id);
      imageUploadQueueRef.current = imageUploadQueueRef.current.filter((item) => item.id !== id);
      const abortController = imageUploadControllersRef.current.get(id);
      abortController?.abort();
      if (!abortController) cancelledImageUploadIdsRef.current.delete(id);
      dismissImageUpload(id);
    },
    [dismissImageUpload],
  );

  const processImageUploadQueue = useCallback(async () => {
    if (imageUploadRunRef.current || !editor || editor.isDestroyed || !editor.isEditable) return;
    const run = Symbol();
    imageUploadRunRef.current = run;

    while (imageUploadRunRef.current === run && imageUploadQueueRef.current.length > 0) {
      const queuedUpload = imageUploadQueueRef.current.shift();
      if (!queuedUpload) continue;

      const {id, file} = queuedUpload;
      if (cancelledImageUploadIdsRef.current.has(id)) {
        cancelledImageUploadIdsRef.current.delete(id);
        continue;
      }
      if (editor.isDestroyed || !editor.isEditable) {
        dismissImageUpload(id);
        continue;
      }

      const abortController = new AbortController();
      imageUploadControllersRef.current.set(id, abortController);
      updateImageUpload(id, {status: 'uploading', progress: 0, error: undefined});

      try {
        const reportUploadProgress = ({progress}: {progress: number}) => {
          if (abortController.signal.aborted || !Number.isFinite(progress)) return;
          updateImageUpload(id, {
            progress: Math.min(100, Math.max(0, Math.round(progress))),
          });
        };
        const src = onImageUpload
          ? await onImageUpload(file, reportUploadProgress, abortController.signal)
          : await fileToDataUrl(file, errorMessages.imageReadFailed);

        if (
          abortController.signal.aborted ||
          cancelledImageUploadIdsRef.current.has(id) ||
          editor.isDestroyed ||
          !editor.isEditable
        ) {
          dismissImageUpload(id);
          continue;
        }

        updateImageUpload(id, {status: 'success', progress: 100});
        if (src) editor.chain().focus().setImage({src, alt: file.name}).run();

        const dismissTimer = setTimeout(() => dismissImageUpload(id), 1600);
        imageUploadDismissTimersRef.current.set(id, dismissTimer);
      } catch (error) {
        if (abortController.signal.aborted || cancelledImageUploadIdsRef.current.has(id)) {
          dismissImageUpload(id);
        } else {
          updateImageUpload(id, {
            status: 'error',
            error: error instanceof Error ? error.message : errorMessages.imageUploadFailed,
          });
        }
      } finally {
        imageUploadControllersRef.current.delete(id);
        cancelledImageUploadIdsRef.current.delete(id);
      }
    }

    if (imageUploadRunRef.current === run) imageUploadRunRef.current = null;
  }, [
    dismissImageUpload,
    editor,
    errorMessages.imageReadFailed,
    errorMessages.imageUploadFailed,
    onImageUpload,
    updateImageUpload,
  ]);

  const uploadImages = useCallback(
    (files: FileList | File[]) => {
      if (!editor || !editor.isEditable) return;
      const selectedFiles = Array.from(files);
      if (selectedFiles.length === 0) return;
      if (selectedFiles.length > TIPTAP_UPLOAD_LIMIT) {
        setUploadError(errorMessages.imageUploadMaxCount);
        return;
      }

      const validationError = selectedFiles
        .map((file) =>
          getImageUploadValidationError(file, {
            invalidType: errorMessages.imageFileOnly,
            maxSize: errorMessages.imageMaxFileSize,
          }),
        )
        .find(Boolean);
      if (validationError) {
        setUploadError(validationError);
        return;
      }

      setUploadError('');
      const queuedUploads = selectedFiles.map((file) => {
        imageUploadIdRef.current += 1;
        return {id: `image-upload-${imageUploadIdRef.current}`, file};
      });
      imageUploadQueueRef.current.push(...queuedUploads);
      setImageUploads((items) => [
        ...items,
        ...queuedUploads.map(({id, file}) => ({
          id,
          fileName: file.name,
          progress: 0,
          status: 'pending' as const,
        })),
      ]);
      void processImageUploadQueue();
    },
    [
      editor,
      errorMessages.imageFileOnly,
      errorMessages.imageMaxFileSize,
      errorMessages.imageUploadMaxCount,
      processImageUploadQueue,
    ],
  );

  const handleImageFiles = useCallback(
    (files: FileList | File[] | null) => {
      const selectedFiles = Array.from(files ?? []);
      if (selectedFiles.length === 0) return false;
      void uploadImages(selectedFiles);
      return true;
    },
    [uploadImages],
  );

  const handleImageInputChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      handleImageFiles(event.currentTarget.files);
      event.currentTarget.value = '';
    },
    [handleImageFiles],
  );

  useEffect(
    function watchEditorSelection() {
      if (!editor) return;

      const updateSelection = () => {
        lastSelectionRef.current = getCurrentSelectionRange(editor);
      };

      updateSelection();
      editor.on('selectionUpdate', updateSelection);
      editor.on('transaction', updateSelection);

      return () => {
        editor.off('selectionUpdate', updateSelection);
        editor.off('transaction', updateSelection);
      };
    },
    [editor],
  );

  useEffect(
    function watchEditorChanges() {
      if (!editor || editor.isDestroyed) return;

      const dom = editor.view.dom;
      let composing = false;
      let frame: number | null = null;
      let pendingDoc: Editor['state']['doc'] | null = null;

      const emitChange = () =>
        onChangeRef.current?.({editor, html: editor.getHTML(), json: editor.getJSON()});

      const handleUpdate = ({transaction, appendedTransactions}: EditorEvents['update']) => {
        if (!transaction.docChanged && !appendedTransactions.some((tr) => tr.docChanged)) return;
        if (composing || frame !== null) {
          pendingDoc = editor.state.doc;
          return;
        }
        emitChange();
      };

      const startComposition = () => {
        composing = true;
        if (frame !== null) window.cancelAnimationFrame(frame);
        frame = null;
      };

      const endComposition = () => {
        composing = false;
        if (frame !== null) window.cancelAnimationFrame(frame);
        frame = window.requestAnimationFrame(() => {
          frame = null;
          // Do not emit a silent content replacement that superseded this composition.
          const shouldEmit = !editor.isDestroyed && pendingDoc === editor.state.doc;
          pendingDoc = null;
          if (shouldEmit) emitChange();
        });
      };

      editor.on('update', handleUpdate);
      dom.addEventListener('compositionstart', startComposition, true);
      dom.addEventListener('compositionend', endComposition, true);

      return () => {
        editor.off('update', handleUpdate);
        dom.removeEventListener('compositionstart', startComposition, true);
        dom.removeEventListener('compositionend', endComposition, true);
        if (frame !== null) window.cancelAnimationFrame(frame);
      };
    },
    [editor],
  );

  const resetImageUploads = useCallback(() => {
    imageUploadRunRef.current = null;
    imageUploadQueueRef.current = [];
    imageUploadControllersRef.current.forEach((controller) => controller.abort());
    imageUploadControllersRef.current.clear();
    imageUploadDismissTimersRef.current.forEach((timer) => clearTimeout(timer));
    imageUploadDismissTimersRef.current.clear();
    cancelledImageUploadIdsRef.current.clear();
    if (imageUploadMountedRef.current) {
      setImageUploads([]);
      setUploadError('');
    }
  }, []);

  const replaceDocumentContent = useCallback((target: Editor, nextContent: string | JSONContent, emitUpdate: boolean) => {
    resetImageUploads();
    lastSelectionRef.current = null;
    setLinkSelection(null);
    setLinkInputValue('');
    setMobileView('main');
    resetEditorHistory(target);
    return target.chain().setMeta('addToHistory', false).setContent(nextContent, {emitUpdate}).run();
  }, [resetImageUploads]);

  const openDocumentContent = useCallback((nextContent: JSONContent) => {
    if (!editor?.isEditable || editor.isDestroyed) return false;
    setMarkdownContentError(false);
    return replaceDocumentContent(editor, nextContent, true);
  }, [editor, replaceDocumentContent]);

  useEffect(function manageImageUploadLifecycle() {
    imageUploadMountedRef.current = true;

    return () => {
      imageUploadMountedRef.current = false;
      resetImageUploads();
    };
  }, [resetImageUploads]);

  useEffect(
    function syncEditable() {
      editor?.setEditable(editable);
      if (!editable) {
        for (const {id} of imageUploadQueueRef.current) cancelImageUpload(id);
        for (const id of imageUploadControllersRef.current.keys()) cancelImageUpload(id);
      }
    },
    [cancelImageUpload, editable, editor],
  );

  useEffect(
    function syncControlledTheme() {
      if (theme) setUncontrolledTheme(theme);
    },
    [theme],
  );

  useEffect(
    function syncInternalContent() {
      if (!internalEditor || externalEditor) return;

      const documentChanged = lastDocumentKeyRef.current !== documentKey;
      lastDocumentKeyRef.current = documentKey;
      const nextContentKey = getContentSyncKey(content, contentType);
      if (!documentChanged && (content === undefined || lastExternalContentKeyRef.current === nextContentKey)) return;

      lastExternalContentKeyRef.current = nextContentKey;
      let nextContent = normalizeTiptapContent(content);
      if (isMarkdownContent && typeof nextContent === 'string') {
        try {
          nextContent = parseMarkdownDocument(internalEditor, nextContent);
        } catch {
          setMarkdownContentError(true);
          return;
        }
      }
      setMarkdownContentError(false);
      if (!documentChanged && getEditorContentSyncKeys(internalEditor).has(getContentSyncKey(nextContent))) return;

      replaceDocumentContent(internalEditor, nextContent, false);
    },
    [content, contentType, documentKey, externalEditor, internalEditor, isMarkdownContent, replaceDocumentContent],
  );

  useEffect(function watchMobileViewport() {
    if (typeof window === 'undefined') return;
    const mediaQuery = window.matchMedia('(max-width: 48rem)');
    const updateMobileState = () => setIsMobile(mediaQuery.matches);
    updateMobileState();
    mediaQuery.addEventListener('change', updateMobileState);
    return () => mediaQuery.removeEventListener('change', updateMobileState);
  }, []);

  useEffect(
    function resetMobileSubviewOnDesktop() {
      if (!isMobile && mobileView !== 'main') setMobileView('main');
    },
    [isMobile, mobileView],
  );

  useEffect(
    function syncLinkInputFromSelection() {
      if (mobileView !== 'link') return;
      setLinkInputValue(resolvedEditorState.linkHref);
    },
    [mobileView, resolvedEditorState.linkHref],
  );

  return {
    editor,
    editorState: resolvedEditorState,
    fileInputRef,
    portalContainer,
    setPortalContainer,
    isMobile,
    mobileView,
    setMobileView,
    linkInputValue,
    setLinkInputValue,
    canOpenLink,
    uploading,
    imageUploads,
    uploadError,
    markdownContentError,
    resolvedTheme,
    commands: {
      openDocumentContent,
      focusEditor,
      rememberSelection,
      undo,
      redo,
      setParagraph,
      toggleHeading,
      toggleList,
      toggleBlockquote,
      toggleCodeBlock,
      setCodeBlockLanguage,
      insertHorizontalRule,
      toggleCustomBlock,
      setCalloutBorderColor,
      setCalloutBorderWidth,
      setCalloutBackgroundColor,
      unsetCallout,
      runTableAction,
      toggleMark,
      setTextColor,
      unsetTextColor,
      setHighlight,
      unsetHighlight,
      setTextAlign,
      openLinkEditor,
      openLink,
      applyLink,
      unsetLink,
      toggleTheme,
      openImagePicker,
      cancelImageUpload,
      dismissImageUpload,
      handleImageFiles,
      handleImageInputChange,
    },
  };
}
