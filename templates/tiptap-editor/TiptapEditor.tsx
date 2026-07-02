import { ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Highlight } from '@tiptap/extension-highlight';
import { HorizontalRule } from '@tiptap/extension-horizontal-rule';
import { Image } from '@tiptap/extension-image';
import { Link } from '@tiptap/extension-link';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import { Subscript } from '@tiptap/extension-subscript';
import { Superscript } from '@tiptap/extension-superscript';
import { TableKit } from '@tiptap/extension-table';
import { TextAlign } from '@tiptap/extension-text-align';
import { Color, TextStyle } from '@tiptap/extension-text-style';
import { Typography } from '@tiptap/extension-typography';
import { EditorContent, useEditor } from '@tiptap/react';
import { StarterKit } from '@tiptap/starter-kit';

import { Callout } from './extensions';
import type { TiptapEditorLabels, TiptapEditorProps, TiptapEditorTheme } from './types';

const DEFAULT_CONTENT = '<p></p>';
const DEFAULT_TEXT_COLOR = '#111827';
const DEFAULT_HIGHLIGHT_COLOR = '#fde68a';
const MAX_DATA_IMAGE_LENGTH = 10 * 1024 * 1024;
const SAFE_DATA_IMAGE_PATTERN = /^data:image\/(png|jpeg|jpg|gif|webp);base64,[a-z0-9+/=]+$/i;
const DEFAULT_LABELS: TiptapEditorLabels = {
  placeholder: 'Write something...',
  undo: 'Undo',
  redo: 'Redo',
  paragraph: 'Paragraph',
  heading: 'Heading',
  bold: 'Bold',
  italic: 'Italic',
  strike: 'Strike',
  code: 'Code block',
  blockquote: 'Blockquote',
  bulletList: 'Bullet list',
  orderedList: 'Ordered list',
  taskList: 'Task list',
  textColor: 'Text color',
  clearTextColor: 'Clear text color',
  highlight: 'Highlight',
  clearHighlight: 'Clear highlight',
  link: 'Link',
  linkUrl: 'Link URL',
  applyLink: 'Apply link',
  removeLink: 'Remove link',
  image: 'Image',
  table: 'Table',
  callout: 'Callout',
  horizontalRule: 'Horizontal rule',
  alignLeft: 'Align left',
  alignCenter: 'Align center',
  alignRight: 'Align right',
  alignJustify: 'Align justify',
  subscript: 'Subscript',
  superscript: 'Superscript',
  themeLight: 'Light theme',
  themeDark: 'Dark theme',
  imageUploadFailed: 'Image upload failed.',
};

function cn(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(' ');
}

function getInitialTheme(theme?: TiptapEditorTheme, defaultTheme: TiptapEditorTheme = 'dark') {
  if (theme) return theme;
  if (typeof window === 'undefined') return defaultTheme;
  const stored = window.localStorage.getItem('tiptap-editor-theme');
  return stored === 'light' || stored === 'dark' ? stored : defaultTheme;
}

function fileToDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Unable to read image file.'));
    });
    reader.addEventListener('error', () => reject(reader.error ?? new Error('Unable to read image file.')));
    reader.readAsDataURL(file);
  });
}

function isSafeHref(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return false;

  try {
    const parsed = new URL(trimmed);
    return ['http:', 'https:', 'mailto:', 'tel:'].includes(parsed.protocol);
  } catch {
    return false;
  }
}

function normalizeHref(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return '';
  const withProtocol = /^(https?:|mailto:|tel:)/i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return isSafeHref(withProtocol) ? withProtocol : '';
}

function isSafeImageSrc(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return false;

  if (trimmed.startsWith('data:')) {
    return trimmed.length <= MAX_DATA_IMAGE_LENGTH && SAFE_DATA_IMAGE_PATTERN.test(trimmed);
  }

  try {
    const parsed = new URL(trimmed, typeof window === 'undefined' ? 'http://localhost' : window.location.origin);
    return ['http:', 'https:', 'blob:'].includes(parsed.protocol);
  } catch {
    return false;
  }
}

function ToolbarButton({
  label,
  active,
  disabled,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      className={cn('tiptap-editor-toolbar-button', active && 'is-active')}
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function ToolbarDivider() {
  return <span className="tiptap-editor-toolbar-divider" aria-hidden="true" />;
}

export function TiptapEditor({
  content = DEFAULT_CONTENT,
  editable = true,
  autofocus = false,
  placeholder,
  minHeight = '360px',
  theme,
  defaultTheme = 'dark',
  onThemeChange,
  onChange,
  onImageUpload,
  labels: labelOverrides,
  className,
  style,
  ...props
}: TiptapEditorProps) {
  const labels = useMemo(() => ({ ...DEFAULT_LABELS, ...labelOverrides }), [labelOverrides]);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [resolvedTheme, setResolvedTheme] = useState<TiptapEditorTheme>(() => getInitialTheme(theme, defaultTheme));
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [textColor, setTextColor] = useState(DEFAULT_TEXT_COLOR);
  const [highlightColor, setHighlightColor] = useState(DEFAULT_HIGHLIGHT_COLOR);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ horizontalRule: false, link: false }),
      HorizontalRule,
      Link.configure({
        openOnClick: true,
        autolink: true,
        linkOnPaste: true,
        protocols: ['mailto', { scheme: 'tel', optionalSlashes: true }],
        isAllowedUri: (url, context) => context.defaultValidate(url) && isSafeHref(url),
      }),
      Image.configure({ allowBase64: true, inline: false }),
      TextAlign.configure({ types: ['heading', 'paragraph', 'image'] }),
      Highlight.configure({ multicolor: true }),
      TextStyle,
      Color,
      TaskList,
      TaskItem.configure({ nested: true }),
      TableKit.configure({ table: { resizable: true } }),
      Subscript,
      Superscript,
      Typography,
      Callout,
    ],
    content,
    editable,
    autofocus,
    immediatelyRender: false,
    onUpdate: ({ editor: nextEditor }) => {
      onChange?.({ editor: nextEditor, html: nextEditor.getHTML(), json: nextEditor.getJSON() });
    },
  });

  useEffect(() => {
    if (!editor) return;
    editor.setEditable(editable);
  }, [editable, editor]);

  useEffect(() => {
    if (theme) setResolvedTheme(theme);
  }, [theme]);

  useEffect(() => {
    if (theme || typeof window === 'undefined') return;
    window.localStorage.setItem('tiptap-editor-theme', resolvedTheme);
  }, [resolvedTheme, theme]);

  const isDisabled = !editor || !editable;
  const isEmpty = editor?.isEmpty ?? true;

  const setTheme = (nextTheme: TiptapEditorTheme) => {
    setResolvedTheme(nextTheme);
    onThemeChange?.(nextTheme);
  };

  const applyLink = () => {
    if (!editor) return;
    const href = normalizeHref(linkUrl);
    if (!href) {
      editor.chain().focus().unsetLink().run();
      setLinkOpen(false);
      return;
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href, target: '_blank' }).run();
    setLinkOpen(false);
  };

  const removeLink = () => {
    editor?.chain().focus().extendMarkRange('link').unsetLink().run();
    setLinkOpen(false);
    setLinkUrl('');
  };

  const onSelectImage = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file || !editor) return;

    try {
      setUploadError('');
      if (file.type && !/^image\/(png|jpeg|jpg|gif|webp)$/i.test(file.type)) {
        throw new Error('Unsupported image type.');
      }
      const src = onImageUpload ? await onImageUpload(file) : await fileToDataUrl(file);
      if (!isSafeImageSrc(src)) throw new Error('Unsafe image source.');
      editor.chain().focus().setImage({ src, alt: file.name }).run();
    } catch {
      setUploadError(labels.imageUploadFailed);
    }
  };

  const toggleCallout = () => {
    if (!editor) return;
    const chain = editor.chain().focus() as any;
    if (editor.isActive('callout')) {
      chain.lift('callout').run();
      return;
    }
    chain.wrapIn('callout', {
      borderColor: '#3b82f6',
      backgroundColor: resolvedTheme === 'light' ? 'rgba(59, 130, 246, 0.08)' : 'rgba(96, 165, 250, 0.14)',
    }).run();
  };

  const applyTextColor = (nextColor: string) => {
    setTextColor(nextColor);
    editor?.chain().focus().setColor(nextColor).run();
  };

  const applyHighlightColor = (nextColor: string) => {
    setHighlightColor(nextColor);
    editor?.chain().focus().toggleHighlight({ color: nextColor }).run();
  };

  return (
    <div
      className={cn('tiptap-editor', className)}
      data-theme={resolvedTheme}
      data-editable={editable ? 'true' : 'false'}
      style={{ ...style, minHeight }}
      {...props}
    >
      <div className="tiptap-editor-toolbar" aria-label="Tiptap editor toolbar">
        <ToolbarButton label={labels.undo} disabled={isDisabled || !editor?.can().undo()} onClick={() => editor?.chain().focus().undo().run()}>
          ↶
        </ToolbarButton>
        <ToolbarButton label={labels.redo} disabled={isDisabled || !editor?.can().redo()} onClick={() => editor?.chain().focus().redo().run()}>
          ↷
        </ToolbarButton>
        <ToolbarDivider />

        <select
          className="tiptap-editor-select"
          value={editor?.isActive('heading', { level: 1 }) ? 'h1' : editor?.isActive('heading', { level: 2 }) ? 'h2' : editor?.isActive('heading', { level: 3 }) ? 'h3' : 'paragraph'}
          disabled={isDisabled}
          aria-label={labels.heading}
          onChange={(event) => {
            const value = event.currentTarget.value;
            if (value === 'paragraph') editor?.chain().focus().setParagraph().run();
            if (value === 'h1') editor?.chain().focus().toggleHeading({ level: 1 }).run();
            if (value === 'h2') editor?.chain().focus().toggleHeading({ level: 2 }).run();
            if (value === 'h3') editor?.chain().focus().toggleHeading({ level: 3 }).run();
          }}
        >
          <option value="paragraph">{labels.paragraph}</option>
          <option value="h1">{labels.heading} 1</option>
          <option value="h2">{labels.heading} 2</option>
          <option value="h3">{labels.heading} 3</option>
        </select>

        <ToolbarDivider />
        <ToolbarButton label={labels.bold} active={editor?.isActive('bold')} disabled={isDisabled} onClick={() => editor?.chain().focus().toggleBold().run()}>
          <strong>B</strong>
        </ToolbarButton>
        <ToolbarButton label={labels.italic} active={editor?.isActive('italic')} disabled={isDisabled} onClick={() => editor?.chain().focus().toggleItalic().run()}>
          <em>I</em>
        </ToolbarButton>
        <ToolbarButton label={labels.strike} active={editor?.isActive('strike')} disabled={isDisabled} onClick={() => editor?.chain().focus().toggleStrike().run()}>
          <span className="tiptap-editor-strike">S</span>
        </ToolbarButton>
        <ToolbarButton label={labels.subscript} active={editor?.isActive('subscript')} disabled={isDisabled} onClick={() => editor?.chain().focus().toggleSubscript().run()}>
          x₂
        </ToolbarButton>
        <ToolbarButton label={labels.superscript} active={editor?.isActive('superscript')} disabled={isDisabled} onClick={() => editor?.chain().focus().toggleSuperscript().run()}>
          x²
        </ToolbarButton>

        <ToolbarDivider />
        <label className="tiptap-editor-color" title={labels.textColor} aria-label={labels.textColor}>
          A
          <input type="color" value={textColor} disabled={isDisabled} onChange={(event) => applyTextColor(event.currentTarget.value)} />
        </label>
        <ToolbarButton label={labels.clearTextColor} disabled={isDisabled} onClick={() => editor?.chain().focus().unsetColor().run()}>
          A×
        </ToolbarButton>
        <label className="tiptap-editor-color" title={labels.highlight} aria-label={labels.highlight}>
          ▰
          <input type="color" value={highlightColor} disabled={isDisabled} onChange={(event) => applyHighlightColor(event.currentTarget.value)} />
        </label>
        <ToolbarButton label={labels.clearHighlight} disabled={isDisabled} onClick={() => editor?.chain().focus().unsetHighlight().run()}>
          ▰×
        </ToolbarButton>

        <ToolbarDivider />
        <ToolbarButton label={labels.code} active={editor?.isActive('codeBlock')} disabled={isDisabled} onClick={() => editor?.chain().focus().toggleCodeBlock().run()}>
          {'</>'}
        </ToolbarButton>
        <ToolbarButton label={labels.blockquote} active={editor?.isActive('blockquote')} disabled={isDisabled} onClick={() => editor?.chain().focus().toggleBlockquote().run()}>
          ❝
        </ToolbarButton>
        <ToolbarButton label={labels.callout} active={editor?.isActive('callout')} disabled={isDisabled} onClick={toggleCallout}>
          ⓘ
        </ToolbarButton>
        <ToolbarButton label={labels.horizontalRule} disabled={isDisabled} onClick={() => editor?.chain().focus().setHorizontalRule().run()}>
          ―
        </ToolbarButton>

        <ToolbarDivider />
        <ToolbarButton label={labels.bulletList} active={editor?.isActive('bulletList')} disabled={isDisabled} onClick={() => editor?.chain().focus().toggleBulletList().run()}>
          • List
        </ToolbarButton>
        <ToolbarButton label={labels.orderedList} active={editor?.isActive('orderedList')} disabled={isDisabled} onClick={() => editor?.chain().focus().toggleOrderedList().run()}>
          1. List
        </ToolbarButton>
        <ToolbarButton label={labels.taskList} active={editor?.isActive('taskList')} disabled={isDisabled} onClick={() => editor?.chain().focus().toggleTaskList().run()}>
          ☑
        </ToolbarButton>

        <ToolbarDivider />
        <ToolbarButton label={labels.alignLeft} active={editor?.isActive({ textAlign: 'left' })} disabled={isDisabled} onClick={() => editor?.chain().focus().setTextAlign('left').run()}>
          ⬅
        </ToolbarButton>
        <ToolbarButton label={labels.alignCenter} active={editor?.isActive({ textAlign: 'center' })} disabled={isDisabled} onClick={() => editor?.chain().focus().setTextAlign('center').run()}>
          ⇔
        </ToolbarButton>
        <ToolbarButton label={labels.alignRight} active={editor?.isActive({ textAlign: 'right' })} disabled={isDisabled} onClick={() => editor?.chain().focus().setTextAlign('right').run()}>
          ➡
        </ToolbarButton>
        <ToolbarButton label={labels.alignJustify} active={editor?.isActive({ textAlign: 'justify' })} disabled={isDisabled} onClick={() => editor?.chain().focus().setTextAlign('justify').run()}>
          ☰
        </ToolbarButton>

        <ToolbarDivider />
        <ToolbarButton label={labels.link} active={editor?.isActive('link')} disabled={isDisabled} onClick={() => {
          setLinkUrl(editor?.getAttributes('link').href ?? '');
          setLinkOpen((open) => !open);
        }}>
          🔗
        </ToolbarButton>
        <ToolbarButton label={labels.image} disabled={isDisabled} onClick={() => imageInputRef.current?.click()}>
          🖼
        </ToolbarButton>
        <ToolbarButton label={labels.table} disabled={isDisabled} onClick={() => editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}>
          ▦
        </ToolbarButton>

        <ToolbarDivider />
        <ToolbarButton label={resolvedTheme === 'dark' ? labels.themeLight : labels.themeDark} onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}>
          {resolvedTheme === 'dark' ? '☀' : '☾'}
        </ToolbarButton>
      </div>

      {linkOpen && (
        <div className="tiptap-editor-link-panel">
          <label>
            <span>{labels.linkUrl}</span>
            <input value={linkUrl} placeholder="https://example.com" onChange={(event) => setLinkUrl(event.currentTarget.value)} onKeyDown={(event) => {
              if (event.key === 'Enter') applyLink();
              if (event.key === 'Escape') setLinkOpen(false);
            }} />
          </label>
          <button type="button" onClick={applyLink}>{labels.applyLink}</button>
          <button type="button" onClick={removeLink}>{labels.removeLink}</button>
        </div>
      )}

      <input ref={imageInputRef} className="tiptap-editor-hidden-input" type="file" accept="image/*" onChange={onSelectImage} />
      {uploadError && <p className="tiptap-editor-error" role="alert">{uploadError}</p>}

      <div className="tiptap-editor-content-wrap" style={{ minHeight }}>
        {isEmpty && <div className="tiptap-editor-placeholder">{placeholder ?? labels.placeholder}</div>}
        <EditorContent editor={editor} className="tiptap-editor-content" />
      </div>
    </div>
  );
}

export default TiptapEditor;
