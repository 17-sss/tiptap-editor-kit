import {mergeAttributes, ResizableNodeView, type MarkdownToken} from '@tiptap/core';
import {Image} from '@tiptap/extension-image';
import type {Node as ProseMirrorNode} from '@tiptap/pm/model';

import {decodeMarkdownEntities, renderMarkdownAtomLink, renderMarkdownDestination} from '../markdown';

function renderPlainImageAlt(tokens: MarkdownToken[]): string {
  return tokens.map((token) => {
    if (token.type === 'text') return decodeMarkdownEntities(token.text ?? '');
    if (token.type === 'br') return '\n';
    if (token.type === 'html') return '';
    return token.tokens?.length ? renderPlainImageAlt(token.tokens) : (token.text ?? token.raw ?? '');
  }).join('');
}

const MarkdownImage = Image.extend({
  parseMarkdown(token, helpers) {
    const label = token.tokens ?? helpers.tokenizeInline?.(token.text ?? '');
    return helpers.createNode('image', {
      src: decodeMarkdownEntities(token.href ?? ''),
      alt: label ? renderPlainImageAlt(label) : decodeMarkdownEntities(token.text ?? ''),
      title: token.title ? decodeMarkdownEntities(token.title) : null,
    });
  },

  renderMarkdown(node) {
    const {src = '', alt, title} = node.attrs ?? {};
    const label = String(alt ?? '').replace(/[&\\`*_[\]~<>=|\r\n]/g, (character) => `&#${character.charCodeAt(0)};`);
    return renderMarkdownAtomLink(node, `![${label}](${renderMarkdownDestination(src ?? '', title)})`);
  },
});

const objectTextAligns = ['left', 'center', 'right', 'justify'] as const;
type ObjectTextAlign = (typeof objectTextAligns)[number];

function getObjectTextAlign(node: ProseMirrorNode): ObjectTextAlign | null {
  const textAlign = node.attrs.textAlign;
  if (objectTextAligns.includes(textAlign)) return textAlign;
  return null;
}

function setImageSize(element: HTMLImageElement, width?: number, height?: number) {
  element.style.width = width ? `${width}px` : '';
  // With max-width applied, a fixed height would leave space above and below the image.
  element.style.aspectRatio = width && height ? `${width} / ${height}` : '';
  element.style.height = height && !width ? `${height}px` : '';
}

function syncImageElementAttributes(element: HTMLImageElement, node: ProseMirrorNode) {
  const {src, alt, title, width, height} = node.attrs;

  if (src) element.src = String(src);
  else element.removeAttribute('src');

  if (alt) element.alt = String(alt);
  else element.removeAttribute('alt');

  if (title) element.title = String(title);
  else element.removeAttribute('title');

  setImageSize(element, width, height);

  const textAlign = getObjectTextAlign(node);
  if (textAlign) element.style.textAlign = textAlign;
  else element.style.removeProperty('text-align');
}

function syncImageObjectAlignment(container: HTMLElement, node: ProseMirrorNode) {
  const textAlign = getObjectTextAlign(node);
  if (!textAlign) {
    delete container.dataset.tiptapTextAlign;
    return;
  }

  container.dataset.tiptapTextAlign = textAlign;
}

/**
 * Keeps the resize node-view DOM in sync with object-level attrs such as textAlign.
 * Tiptap's default resizable image node-view only reads HTMLAttributes on creation,
 * so toolbar alignment changes need an explicit node-view update hook.
 */
export const AlignableImage = MarkdownImage.extend({
  addNodeView() {
    if (!this.options.resize || !this.options.resize.enabled || typeof document === 'undefined') {
      return null;
    }

    const {directions, minWidth, minHeight, alwaysPreserveAspectRatio} = this.options.resize;

    return ({node, getPos, HTMLAttributes, editor}) => {
      const element = document.createElement('img');
      element.draggable = false;

      const mergedAttributes = mergeAttributes(this.options.HTMLAttributes, HTMLAttributes);

      Object.entries(mergedAttributes).forEach(([key, value]) => {
        if (value == null) return;

        switch (key) {
          case 'width':
          case 'height':
            return;
          default:
            element.setAttribute(key, String(value));
        }
      });

      const nodeView = new ResizableNodeView({
        element,
        editor,
        node,
        getPos,
        onResize: (width, height) => {
          setImageSize(element, width, height);
        },
        onCommit: (width, height) => {
          const position = getPos();
          if (position === undefined) return;

          this.editor
            .chain()
            .setNodeSelection(position)
            .updateAttributes(this.name, {width, height})
            .run();
        },
        onUpdate: (updatedNode) => {
          if (updatedNode.type !== node.type) return false;

          syncImageElementAttributes(element, updatedNode);
          syncImageObjectAlignment(nodeView.dom as HTMLElement, updatedNode);
          return true;
        },
        options: {
          directions,
          min: {
            width: minWidth,
            height: minHeight,
          },
          preserveAspectRatio: alwaysPreserveAspectRatio === true,
        },
      });

      // The node view constructor sets a fixed height from the initial attributes.
      syncImageElementAttributes(element, node);
      const dom = nodeView.dom as HTMLElement;
      syncImageObjectAlignment(dom, node);

      const revealImageNode = () => {
        dom.style.visibility = '';
        dom.style.pointerEvents = '';
      };

      dom.style.visibility = 'hidden';
      dom.style.pointerEvents = 'none';
      element.onload = revealImageNode;
      element.onerror = revealImageNode;
      if (element.complete) revealImageNode();

      return nodeView;
    };
  },
});

export const InlineImage = MarkdownImage.extend({
  name: 'inlineImage',

  parseHTML() {
    return [
      {tag: 'img[src][data-tiptap-inline-image]', priority: 60},
      {tag: 'a[href] img[src]', priority: 60},
      {tag: 'img[src]', context: 'paragraph/|heading/', priority: 60},
    ];
  },

  markdownTokenizer: {
    name: 'inlineImageHtml',
    level: 'inline',
    start: (source) => source.search(/<img(?=[\s/>])/i),
    tokenize(source) {
      const raw = /^<img(?=[\s/>])(?:[^>"']|"[^"]*"|'[^']*')*>/i.exec(source)?.[0];
      if (!raw) return undefined;

      // Marked parses inline HTML in a separate fragment without its textblock context.
      return {type: 'html', raw, text: raw.replace(/^<img/i, '$& data-tiptap-inline-image'), block: false};
    },
  },

  addCommands: () => ({}),
  addInputRules: () => [],
}).configure({inline: true, HTMLAttributes: {'data-tiptap-inline-image': ''}});
