import type {CSSProperties} from 'react';

import {mergeAttributes, Node} from '@tiptap/core';
import {NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer} from '@tiptap/react';
import type {NodeViewProps} from '@tiptap/react';

export const TIPTAP_CALLOUT_NODE_NAME = 'callout';

const CALLOUT_BORDER_COLOR_CSS_VAR = '--tiptap-callout-border-color';
const CALLOUT_BORDER_WIDTH_CSS_VAR = '--tiptap-callout-border-width';
const CALLOUT_BACKGROUND_COLOR_CSS_VAR = '--tiptap-callout-background-color';
const CALLOUT_BORDER_WIDTHS = new Set(['1px', '2px', '3px', '4px']);
const calloutOpening = /^ {0,3}:::callout(?:[ \t]+\{([^}\n]*)\})?[ \t]*$/;
const calloutClosing = /^ {0,3}:::[ \t]*$/;
const codeFence = /^ {0,3}(`{3,}(?!`)(?=[^`]*$)|~{3,})(.*)$/;

export const Callout = Node.create({
  name: TIPTAP_CALLOUT_NODE_NAME,
  parseMarkdown(token, helpers) {
    const tokens = (token.tokens ?? []).map((child) => child.type === 'text' ? {...child, type: 'paragraph'} : child);
    const content = helpers.parseChildren(tokens);
    return helpers.createNode(this.name, token.attributes, content.length ? content : [{type: 'paragraph'}]);
  },
  renderMarkdown(node, helpers) {
    const attrs = serializeCalloutMarkdownAttributes(node.attrs ?? {});
    return `:::callout${attrs ? ` {${attrs}}` : ''}\n\n${helpers.renderChildren(node.content ?? [], '\n\n')}\n\n:::`;
  },
  markdownTokenizer: {
    name: TIPTAP_CALLOUT_NODE_NAME,
    level: 'block',
    start(source) {
      // Marked passes the paragraph without its first character to block start hooks.
      const boundary = /\n {0,3}:::callout(?=[ \t\n]|$)/.exec(source);
      return boundary ? boundary.index + 1 : -1;
    },
    tokenize(source, _tokens, lexer) {
      const bodyStart = source.indexOf('\n') + 1;
      if (!bodyStart) return undefined;
      const opening = calloutOpening.exec(source.slice(0, bodyStart - 1));
      if (!opening) return undefined;

      let depth = 1;
      let fence = '';
      for (const lineMatch of source.slice(bodyStart).matchAll(/^[^\n]*/gm)) {
        const [line] = lineMatch;
        const fenceMatch = codeFence.exec(line);
        if (fenceMatch) {
          const [, marker, tail] = fenceMatch;
          if (!fence) fence = marker;
          else if (marker.startsWith(fence) && /^[ \t]*$/.test(tail)) fence = '';
          continue;
        }
        if (fence) continue;
        if (calloutOpening.test(line)) depth += 1;
        if (!calloutClosing.test(line)) continue;
        depth -= 1;
        if (depth) continue;

        const bodyEnd = bodyStart + (lineMatch.index ?? 0);
        // Leave the separator newline for Marked, especially between adjacent callouts.
        return {
          type: TIPTAP_CALLOUT_NODE_NAME,
          raw: source.slice(0, bodyEnd + line.length),
          attributes: parseCalloutMarkdownAttributes(opening[1] ?? ''),
          tokens: lexer.blockTokens(source.slice(bodyStart, bodyEnd)),
        };
      }
      return undefined;
    },
  },
  group: 'block',
  content: 'block+',
  defining: true,

  addAttributes() {
    return {
      borderColor: {
        default: '',
        parseHTML: (element) =>
          normalizeCalloutBorderColor(
            element.getAttribute('data-border-color') || element.style.borderColor,
          ),
        renderHTML: (attributes) => getCalloutBorderColorAttributes(attributes.borderColor),
      },
      borderWidth: {
        default: '',
        parseHTML: (element) =>
          normalizeCalloutBorderWidth(
            element.getAttribute('data-border-width') || element.style.borderWidth,
          ),
        renderHTML: (attributes) => getCalloutBorderWidthAttributes(attributes.borderWidth),
      },
      backgroundColor: {
        default: '',
        parseHTML: (element) =>
          normalizeCalloutBackgroundColor(
            element.getAttribute('data-background-color') || element.style.backgroundColor,
          ),
        renderHTML: (attributes) => getCalloutBackgroundColorAttributes(attributes.backgroundColor),
      },
    };
  },

  parseHTML() {
    return [{tag: 'callout'}, {tag: 'emphasize-box'}];
  },

  renderHTML({HTMLAttributes}) {
    const style = getCalloutStyleAttribute(HTMLAttributes);

    return ['callout', mergeAttributes(HTMLAttributes, style ? {style} : {}), 0];
  },

  addNodeView() {
    return ReactNodeViewRenderer(CalloutNodeView);
  },
});

function CalloutNodeView({node}: NodeViewProps) {
  const borderColor = normalizeCalloutBorderColor(node.attrs.borderColor);
  const borderWidth = normalizeCalloutBorderWidth(node.attrs.borderWidth);
  const backgroundColor = normalizeCalloutBackgroundColor(node.attrs.backgroundColor);
  const dynamicStyles = {
    ...(borderColor ? {[CALLOUT_BORDER_COLOR_CSS_VAR]: borderColor} : {}),
    ...(borderWidth ? {[CALLOUT_BORDER_WIDTH_CSS_VAR]: borderWidth} : {}),
    ...(backgroundColor ? {[CALLOUT_BACKGROUND_COLOR_CSS_VAR]: backgroundColor} : {}),
  } as CSSProperties;
  const hasDynamicStyles = borderColor || borderWidth || backgroundColor;

  return (
    <NodeViewWrapper
      as="div"
      className={calloutNodeCn}
      style={hasDynamicStyles ? dynamicStyles : undefined}
      data-tiptap-custom-node="callout"
      data-border-color={borderColor || undefined}
      data-border-width={borderWidth || undefined}
      data-background-color={backgroundColor || undefined}
    >
      <NodeViewContent className={calloutContentCn} />
    </NodeViewWrapper>
  );
}

function getCalloutStyleAttribute(attributes: Record<string, unknown>) {
  const borderColor = normalizeCalloutBorderColor(attributes['data-border-color']);
  const borderWidth = normalizeCalloutBorderWidth(attributes['data-border-width']);
  const backgroundColor = normalizeCalloutBackgroundColor(attributes['data-background-color']);
  const styles = [
    typeof attributes.style === 'string' ? attributes.style.trim() : '',
    borderColor ? `${CALLOUT_BORDER_COLOR_CSS_VAR}: ${borderColor};` : '',
    borderWidth ? `${CALLOUT_BORDER_WIDTH_CSS_VAR}: ${borderWidth};` : '',
    backgroundColor ? `${CALLOUT_BACKGROUND_COLOR_CSS_VAR}: ${backgroundColor};` : '',
  ].filter(Boolean);

  return styles.join(' ');
}

function getCalloutBorderColorAttributes(borderColor: unknown) {
  const normalizedColor = normalizeCalloutBorderColor(borderColor);
  if (!normalizedColor) return {};

  return {'data-border-color': normalizedColor};
}

function getCalloutBorderWidthAttributes(borderWidth: unknown) {
  const normalizedWidth = normalizeCalloutBorderWidth(borderWidth);
  if (!normalizedWidth) return {};

  return {'data-border-width': normalizedWidth};
}

function getCalloutBackgroundColorAttributes(backgroundColor: unknown) {
  const normalizedColor = normalizeCalloutBackgroundColor(backgroundColor);
  if (!normalizedColor) return {};

  return {'data-background-color': normalizedColor};
}

export function normalizeCalloutBorderColor(borderColor: unknown) {
  return normalizeCalloutColor(borderColor);
}

export function normalizeCalloutBackgroundColor(backgroundColor: unknown) {
  return normalizeCalloutColor(backgroundColor);
}

function normalizeCalloutColor(value: unknown) {
  const color = String(value ?? '').trim();
  return /^#[0-9a-f]{6}$/i.test(color) ? color : '';
}

export function normalizeCalloutBorderWidth(borderWidth: unknown) {
  const width = String(borderWidth ?? '').trim();
  return CALLOUT_BORDER_WIDTHS.has(width) ? width : '';
}

function parseCalloutMarkdownAttributes(attributeString: string) {
  const borderColorMatch = attributeString.match(/(?:^|\s)borderColor\s*=\s*["']([^"']+)["']/);
  const borderWidthMatch = attributeString.match(/(?:^|\s)borderWidth\s*=\s*["']([^"']+)["']/);
  const backgroundColorMatch = attributeString.match(
    /(?:^|\s)backgroundColor\s*=\s*["']([^"']+)["']/,
  );
  const borderColor = normalizeCalloutBorderColor(borderColorMatch?.[1]);
  const borderWidth = normalizeCalloutBorderWidth(borderWidthMatch?.[1]);
  const backgroundColor = normalizeCalloutBackgroundColor(backgroundColorMatch?.[1]);

  return {
    ...(borderColor ? {borderColor} : {}),
    ...(borderWidth ? {borderWidth} : {}),
    ...(backgroundColor ? {backgroundColor} : {}),
  };
}

function serializeCalloutMarkdownAttributes(attributes: Record<string, unknown>) {
  const borderColor = normalizeCalloutBorderColor(attributes.borderColor);
  const borderWidth = normalizeCalloutBorderWidth(attributes.borderWidth);
  const backgroundColor = normalizeCalloutBackgroundColor(attributes.backgroundColor);
  const serializedAttributes = [
    borderColor ? `borderColor="${borderColor}"` : '',
    borderWidth ? `borderWidth="${borderWidth}"` : '',
    backgroundColor ? `backgroundColor="${backgroundColor}"` : '',
  ].filter(Boolean);

  return serializedAttributes.join(' ');
}

const calloutNodeCn = 'tiptap-editor-callout-node';

const calloutContentCn = 'tiptap-editor-callout-content';
