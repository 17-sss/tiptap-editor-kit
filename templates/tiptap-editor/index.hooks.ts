import {useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore} from 'react';

import {getHTMLFromFragment, mergeAttributes, type EditorEvents, type JSONContent} from '@tiptap/core';
import {Highlight} from '@tiptap/extension-highlight';
import {HorizontalRule} from '@tiptap/extension-horizontal-rule';
import {Subscript} from '@tiptap/extension-subscript';
import {Superscript} from '@tiptap/extension-superscript';
import {Table, TableKit} from '@tiptap/extension-table';
import {TextAlign} from '@tiptap/extension-text-align';
import {Color, TextStyle} from '@tiptap/extension-text-style';
import {Typography} from '@tiptap/extension-typography';
import {Selection} from '@tiptap/extensions';
import {history} from '@tiptap/pm/history';
import type {Node as ProseMirrorNode} from '@tiptap/pm/model';
import {NodeSelection} from '@tiptap/pm/state';
import {CellSelection, columnResizing, columnResizingPluginKey} from '@tiptap/pm/tables';
import {liftTarget} from '@tiptap/pm/transform';
import {useEditor, useEditorState, type Editor} from '@tiptap/react';

import {createChangePayload} from './changePayload';
import {emptyTiptapEditorState} from './constants';
import {isSavedHtmlDocument, parseDocumentFile} from './documentFiles';
import {ActiveTableDecoration} from './extensions/ActiveTableDecoration';
import {AlignableImage, InlineImage} from './extensions/AlignableImage';
import {AlignableTableView} from './extensions/AlignableTableView';
import {Callout, TIPTAP_CALLOUT_NODE_NAME} from './extensions/Callout';
import {CodeBlockWithCopy} from './extensions/CodeBlockWithCopy';
import {Details, DetailsSummary} from './extensions/Details';
import {EditorLink} from './extensions/EditorLink';
import {EditorMarkdown, isCurrentMarkdown} from './extensions/EditorMarkdown';
import {EditorBlockMath, EditorInlineMath} from './extensions/EditorMath';
import {EditorStarterKit} from './extensions/EditorStarterKit';
import {documentForExport, EditorTrailingNode, hasContentChange} from './extensions/EditorTrailingNode';
import {MarkdownTaskItem, MarkdownTaskList} from './extensions/MarkdownLists';
import {PasteMarkdown} from './extensions/PasteMarkdown';
import {
  canUseLinkHref,
  deriveTiptapEditorState,
  getStoredTiptapEditorTheme,
  getSystemEditorTheme,
  isSafeHref,
  isTiptapTableActive,
  normalizeTiptapContent,
  setStoredTiptapEditorTheme,
  toTiptapCodeBlockLanguage,
} from './functions';
import {tiptapEditorLowlight} from './lowlight';
import {applySelectedBlock} from './selectedBlock';
import {useImageUploads, type ImageUploadOptions} from './useImageUploads';
import type {
  DocumentSaveSnapshot,
  DocumentSaveSnapshots,
  TiptapCalloutBorderWidth,
  TiptapCodeBlockLanguage,
  TiptapCustomBlockType,
  TiptapEditorContentType,
  TiptapEditorProps,
  TiptapEditorState,
  TiptapEditorTheme,
  TiptapHeadingLevel,
  TiptapListType,
  TiptapMarkType,
  TiptapTableAction,
  TiptapTextAlign,
} from './types';

type TiptapSelectionRange = {from: number; to: number} & (
  | {type: 'node'; nodeType: string}
  | {type: 'cell'; anchorCell: number; headCell: number}
  | {type: 'text'}
);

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

type ExternalContent =
  | {type: TiptapEditorContentType; source: string}
  | {type: 'json'; doc: ProseMirrorNode};

interface ContentError {
  message: 'markdown.invalidContent' | 'document.invalidJSON' | 'document.openFailed';
  unavailable: boolean;
}

function parseJSONContent({schema}: Editor, source: JSONContent) {
  try {
    // A content prop can also supply a single block or an empty document.
    let doc = schema.nodeFromJSON(Array.isArray(source) ? {type: 'doc', content: source} : source);
    if (doc.type !== schema.topNodeType) {
      const block = doc.isInline ? schema.nodes.paragraph.create(null, doc) : doc;
      doc = schema.topNodeType.create(null, block);
    } else if (!doc.childCount) {
      doc = schema.topNodeType.create(null, schema.nodes.paragraph.create());
    }
    doc.check();
    return doc;
  } catch {
    return null;
  }
}

// React uses the server snapshot for hydration, but skips it for client-only mounts.
const subscribeToHydration = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;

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

export const tiptapEditorExtensions = [
  EditorStarterKit.configure({
    codeBlock: false,
    horizontalRule: false,
    link: false,
    trailingNode: false,
  }),

  EditorTrailingNode,
  CodeBlockWithCopy.configure({
    lowlight: tiptapEditorLowlight,
    defaultLanguage: 'plaintext',
    enableTabIndentation: true,
    tabSize: 2,
  }),

  EditorLink.configure({
    openOnClick: true,
    autolink: true,
    linkOnPaste: true,
    isAllowedUri: (url, {protocols}) => isSafeHref(url, protocols),
    HTMLAttributes: {
      target: '_blank',
      rel: 'noopener noreferrer nofollow',
    },
  }),

  TextStyle.extend({
    renderHTML({HTMLAttributes}) {
      const attrs = mergeAttributes(this.options.HTMLAttributes, HTMLAttributes);
      // DOMSerializer uses cssText, which turns the color picker's hex value into rgb().
      // Keep the original color in both HTML and Markdown, including inline nested marks.
      if (typeof document !== 'undefined' && Object.keys(attrs).length === 1 &&
          typeof attrs.style === 'string' && /^color: [^;{}]+$/i.test(attrs.style)) {
        const span = document.createElement('span');
        span.setAttribute('style', attrs.style);
        return span;
      }
      return ['span', attrs, 0];
    },
  }),
  Color.configure({types: [TextStyle.name]}),
  HorizontalRule,
  TextAlign.configure({types: ['heading', 'paragraph', 'image', 'table']}),
  MarkdownTaskList,
  MarkdownTaskItem.configure({nested: true}),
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
  InlineImage,
  Typography,
  Superscript,
  Subscript,
  Selection,

  TableKit.configure({table: false}),
  Table.extend({
    addProseMirrorPlugins() {
      const plugins = this.parent?.() ?? [];
      // Tiptap skips this plugin when the editor starts in preview. The plugin
      // itself checks view.editable on each interaction, including after unlock.
      if (!this.options.resizable || plugins.some((plugin) => plugin.spec.key === columnResizingPluginKey)) return plugins;
      const {handleWidth, cellMinWidth, lastColumnResizable} = this.options;
      return [
        columnResizing({handleWidth, cellMinWidth, defaultCellMinWidth: cellMinWidth, lastColumnResizable, View: null}),
        ...plugins,
      ];
    },
    renderMarkdown(node, helpers, context) {
      // The parent already separates blocks. Extra newlines add a paragraph between two tables.
      return this.parent?.(node, helpers, context).trim() ?? '';
    },
    markdownTokenizer: {
      ...Table.config.markdownTokenizer!,
      // Probing a paragraph without its first character can manufacture a table mid-line.
      start: () => -1,
      tokenize(source, tokens, lexer) {
        // Explicit disclosure blocks are never GFM tables, even when line 1 has `|` and line 2 is `---` or `|---|`.
        if (/^ {0,3}<details(?=[\s>])/i.test(source)) return undefined;
        // A GFM table must have a delimiter row on its second line. Check it in O(1)
        // so non-table blocks (even with pipes on line 1) never scan the rest of the document.
        const firstNewline = source.indexOf('\n');
        if (firstNewline === -1) return undefined;
        const secondStart = firstNewline + 1;
        const secondNewline = source.indexOf('\n', secondStart);
        const secondLine = secondNewline === -1
          ? source.slice(secondStart)
          : source.slice(secondStart, secondNewline);
        if (!/^[ \t]{0,3}\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*\r?$/.test(secondLine)) {
          return undefined;
        }
        if (!secondLine.includes('-') || (!secondLine.includes('|') && !source.slice(0, firstNewline).includes('|'))) {
          return undefined;
        }
        return Table.config.markdownTokenizer!.tokenize.call(this, source, tokens, lexer);
      },
    },
  }).configure({
    resizable: true,
    View: AlignableTableView,
  }),

  ActiveTableDecoration,
  Callout,
  DetailsSummary,
  Details,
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
  | 'themeOptions'
  | 'defaultTheme'
  | 'onThemeChange'
  | 'onChange'
  | 'onImageUpload'
> {
  imageUploads: ImageUploadOptions;
}

export function useTiptapEditor({
  content,
  contentType = 'html',
  documentKey,
  editor: externalEditor,
  editable = true,
  autofocus = false,
  theme: legacyTheme,
  defaultTheme: legacyDefaultTheme,
  onThemeChange: legacyOnThemeChange,
  themeOptions,
  onChange,
  onImageUpload,
  imageUploads,
}: UseTiptapEditorProps) {
  const parseAsDocument = typeof content === 'string' && (contentType === 'markdown' || isSavedHtmlDocument(content));
  const lastSelectionRef = useRef<TiptapSelectionRange | null>(null);
  const lastExternalContent = useRef<ExternalContent | null>(
    parseAsDocument || typeof content === 'object' ? null : {type: contentType, source: content ?? ''},
  );
  const lastDocumentKeyRef = useRef(documentKey);
  const saveSnapshots = useRef<DocumentSaveSnapshots>({});
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const internalEditor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: false,
    injectCSS: false,
    // PasteMarkdown owns formatting shortcuts; keep URL detection on paste.
    enablePasteRules: [EditorLink],
    autofocus,
    editable,
    extensions: tiptapEditorExtensions,
    content: parseAsDocument ? '' : normalizeTiptapContent(content),
    onBeforeCreate({editor}) {
      // Validate initial JSON before the view renders it. Keep Tiptap's
      // initial selection and autofocus behavior for valid documents.
      if (!content || typeof content === 'string') return;
      const doc = parseJSONContent(editor, content);
      if (!doc || content.type !== 'doc' || !content.content?.length) {
        editor.setOptions({content: doc?.toJSON() ?? ''});
      }
    },
    editorProps: tiptapEditorProps,
  });

  const editor = externalEditor ?? internalEditor;

  const editorState = useEditorState({
    editor,
    selector: ({editor: currentEditor}): TiptapEditorState =>
      deriveTiptapEditorState(currentEditor ?? null),
  });

  const [linkInputValue, setLinkInputValue] = useState('');
  const uploads = useImageUploads(editor, {...imageUploads, documentKey, onImageUpload});
  const resetImageUploads = uploads.reset;
  const [contentError, setContentError] = useState<ContentError>();
  const contentUnavailable = !externalEditor && !!contentError?.unavailable;
  const [portalContainer, setPortalContainer] = useState<HTMLDivElement | null>(null);
  const [linkSelection, setLinkSelection] = useState<TiptapSelectionRange | null>(null);
  const preference = themeOptions?.value ?? legacyTheme;
  const system = preference === 'system';
  const theme = preference === 'light' || preference === 'dark' ? preference : undefined;
  const defaultTheme = themeOptions?.defaultValue ?? legacyDefaultTheme;
  const onThemeChange = themeOptions?.onChange ?? legacyOnThemeChange;
  const canUseBrowserTheme = useSyncExternalStore(subscribeToHydration, clientSnapshot, serverSnapshot);
  const [browserSystemTheme, setSystemTheme] = useState<TiptapEditorTheme>(getSystemEditorTheme);
  const systemTheme = canUseBrowserTheme ? browserSystemTheme : 'dark';
  useEffect(() => {
    if (!system || !window.matchMedia) return;
    const media = window.matchMedia('(prefers-color-scheme: light)');
    const update = () => setSystemTheme(media.matches ? 'light' : 'dark');
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [system]);
  const [uncontrolledTheme, setUncontrolledTheme] = useState<TiptapEditorTheme>(
    () => theme ?? (preference === undefined ? getStoredTiptapEditorTheme() : null) ?? defaultTheme ?? getSystemEditorTheme(),
  );

  const manualTheme = canUseBrowserTheme ? uncontrolledTheme : defaultTheme ?? 'dark';
  const requestedName = system ? themeOptions?.systemThemes?.[systemTheme] ?? systemTheme : preference ?? manualTheme;
  const definitions = themeOptions?.themes;
  const custom = requestedName !== 'light' && requestedName !== 'dark' && requestedName !== 'system'
    && definitions && Object.prototype.hasOwnProperty.call(definitions, requestedName) ? definitions[requestedName] : undefined;
  const resolvedTheme = custom?.base ?? (requestedName === 'light' || requestedName === 'dark'
    ? requestedName : system ? systemTheme : defaultTheme ?? 'light');
  const themeName = custom ? requestedName : resolvedTheme;
  const themeTokens = {...themeOptions?.tokens?.[resolvedTheme], ...custom?.tokens};
  const showThemeToggle = !system && themeOptions?.showToggle !== false
    && (themeOptions?.value === undefined || (theme !== undefined && Boolean(onThemeChange)));
  const resolvedEditorState = editorState ?? emptyTiptapEditorState;
  const canOpenLink = canUseLinkHref(editor, linkInputValue);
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
      restoreEditorSelection(editor, lastSelectionRef.current).command(applySelectedBlock('blockquote')).run(),
    );
  }, [runCommand]);

  const toggleDetails = useCallback(() => {
    runCommand((editor) => {
      if (!editor.schema.nodes.details || !editor.commands.toggleDetails) return;
      restoreEditorSelection(editor, lastSelectionRef.current).toggleDetails().run();
    });
  }, [runCommand]);

  const toggleCodeBlock = useCallback(() => {
    runCommand((editor) =>
      restoreEditorSelection(editor, lastSelectionRef.current).command(applySelectedBlock('codeBlock')).run(),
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

        command.command(applySelectedBlock('codeBlock', attributes)).run();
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
    (type: TiptapCustomBlockType) => runCommand((editor) =>
      restoreEditorSelection(editor, lastSelectionRef.current).command(applySelectedBlock(type)).run(),
    ),
    [runCommand],
  );

  const applyCalloutStyle = useCallback(
    (attributes: Record<string, string>) => runCommand((editor) =>
      restoreEditorSelection(editor, lastSelectionRef.current).command(applySelectedBlock('callout', attributes)).run(),
    ),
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
  }, [linkSelection, runCommand]);

  const setTheme = useCallback(
    (nextTheme: TiptapEditorTheme) => {
      if (!theme) setUncontrolledTheme(nextTheme);
      if (!themeOptions?.value) setStoredTiptapEditorTheme(nextTheme);
      onThemeChange?.(nextTheme);
    },
    [onThemeChange, theme, themeOptions?.value],
  );

  const toggleTheme = useCallback(() => {
    setTheme(resolvedTheme === 'dark' ? 'light' : 'dark');
  }, [resolvedTheme, setTheme]);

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

      const emitChange = () => onChangeRef.current?.(createChangePayload(editor));

      const handleUpdate = (event: EditorEvents['update']) => {
        if (!hasContentChange(event)) return;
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

  const replaceDocumentContent = useCallback((target: Editor, nextContent: string | JSONContent | ProseMirrorNode, emitUpdate: boolean) => {
    saveSnapshots.current = {};
    resetImageUploads();
    lastSelectionRef.current = null;
    setLinkSelection(null);
    setLinkInputValue('');
    resetEditorHistory(target);
    return target.chain()
      .setMeta('addToHistory', false)
      .setMeta(columnResizingPluginKey, {setHandle: -1})
      .setContent(nextContent, {emitUpdate})
      .run();
  }, [resetImageUploads]);

  const openDocumentContent = useCallback((nextContent: JSONContent) => {
    if (!editor || editor.isDestroyed || !editable || (!editor.isEditable && !contentUnavailable)) return false;
    if (!replaceDocumentContent(editor, nextContent, true)) return false;
    // A file can be the first valid document after an initial load error.
    lastExternalContent.current ??= {type: 'json', doc: documentForExport(editor.state.doc)};
    setContentError(undefined);
    return true;
  }, [editor, editable, contentUnavailable, replaceDocumentContent]);

  useLayoutEffect(() => {
    if (!editor || editor.isDestroyed) return;
    editor.setEditable(editable && !contentUnavailable);
    if (!editable || contentUnavailable) return;
    // The plugin listens on window until mouseup. End any drag before the
    // editor becomes read-only, is replaced, or loses its DOM on unmount.
    return () => {
      if (editor.isDestroyed) return;
      const resize = columnResizingPluginKey.getState(editor.state);
      if (resize && (resize.activeHandle >= 0 || resize.dragging)) {
        editor.commands.setMeta(columnResizingPluginKey, {setHandle: -1});
      }
    };
  }, [editable, editor, contentUnavailable]);

  useEffect(
    function syncControlledTheme() {
      if (theme) setUncontrolledTheme(theme);
    },
    [theme],
  );

  useLayoutEffect(
    function syncInternalContent() {
      if (!internalEditor || externalEditor) return;

      const documentChanged = lastDocumentKeyRef.current !== documentKey;
      lastDocumentKeyRef.current = documentKey;
      if (!documentChanged && content === undefined) return;

      const previous = documentChanged ? null : lastExternalContent.current;
      const {doc, schema} = internalEditor.state;
      const source = normalizeTiptapContent(content);
      let nextContent: string | ProseMirrorNode;

      const consumeSave = (matches: (snapshot: DocumentSaveSnapshot) => boolean) => {
        if (documentChanged) return false;
        const snapshots = saveSnapshots.current;
        for (const key of ['pending', 'completed', 'previous'] as const) {
          const snapshot = snapshots[key];
          if (snapshot && matches(snapshot)) {
            delete snapshots[key];
            return true;
          }
        }
        return false;
      };

      const rejectContent = (message: ContentError['message']) => {
        // Preserve a current draft, but never expose it under a different key.
        if (documentChanged) {
          lastExternalContent.current = null;
          replaceDocumentContent(internalEditor, '', false);
        }
        setContentError({message, unavailable: !previous});
      };

      setContentError(undefined);
      if (typeof source === 'string') {
        if (previous?.type === contentType && previous.source === source) return;
        const currentMarkdown = contentType === 'markdown' && !documentChanged && isCurrentMarkdown(internalEditor, source);
        if (consumeSave((saved) => saved[contentType] === source) || currentMarkdown) {
          lastExternalContent.current = {type: contentType, source};
          return;
        }
        nextContent = source;
        if (parseAsDocument) {
          try {
            // Tiptap strips whitespace-only text nodes between syntax spans
            // when a saved HTML document is passed directly to setContent.
            nextContent = schema.nodeFromJSON(parseDocumentFile(internalEditor, contentType, source));
          } catch {
            return rejectContent(contentType === 'markdown' ? 'markdown.invalidContent' : 'document.openFailed');
          }
        }
        lastExternalContent.current = {type: contentType, source};
      } else {
        const parsed = parseJSONContent(internalEditor, source);
        if (!parsed) return rejectContent('document.invalidJSON');
        // JSON key order and omitted schema defaults are not document changes.
        nextContent = parsed;
        if (previous?.type === 'json' && previous.doc.eq(nextContent)) return;
        lastExternalContent.current = {type: 'json', doc: nextContent};
        if (consumeSave((saved) => saved.doc.eq(parsed))) return;
      }
      if (!documentChanged) {
        // onChange omits the typing paragraph. A host reading directly from
        // the live editor can still send it back with the rest of the document.
        const exported = documentForExport(doc);
        if (typeof nextContent === 'string') {
          if (getHTMLFromFragment(exported.content, schema) === nextContent ||
              (exported !== doc && internalEditor.getHTML() === nextContent)) return;
        } else if (exported.eq(nextContent) || (exported !== doc && doc.eq(nextContent))) return;
      }

      replaceDocumentContent(internalEditor, nextContent, false);
    },
    [content, contentType, documentKey, externalEditor, internalEditor, parseAsDocument, replaceDocumentContent],
  );

  return {
    editor,
    saveSnapshots,
    editorState: resolvedEditorState,
    fileInputRef: uploads.fileInputRef,
    portalContainer,
    setPortalContainer,
    linkInputValue,
    setLinkInputValue,
    canOpenLink,
    uploading: uploads.pending > 0,
    saveBlocked: uploads.pending + uploads.failed > 0,
    imageUploads: uploads.items,
    contentError: externalEditor ? undefined : contentError?.message,
    contentUnavailable,
    resolvedTheme,
    themeName,
    themeTokens,
    showThemeToggle,
    commands: {
      openDocumentContent,
      isSaveBlocked: uploads.isSaveBlocked,
      focusEditor,
      rememberSelection,
      undo,
      redo,
      setParagraph,
      toggleHeading,
      toggleList,
      toggleBlockquote,
      toggleDetails,
      toggleCodeBlock,
      setCodeBlockLanguage,
      insertHorizontalRule,
      toggleCustomBlock,
      setCalloutBorderColor: (borderColor: string) => applyCalloutStyle({borderColor}),
      setCalloutBorderWidth: (borderWidth: TiptapCalloutBorderWidth) => applyCalloutStyle({borderWidth}),
      setCalloutBackgroundColor: (backgroundColor: string) => applyCalloutStyle({backgroundColor}),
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
      openImagePicker: uploads.openImagePicker,
      cancelImageUpload: uploads.remove,
      dismissImageUpload: uploads.remove,
      retryImageUpload: uploads.retry,
      handleImageFiles: uploads.handleImageFiles,
      handleImageInputChange: uploads.handleImageInputChange,
    },
  };
}
