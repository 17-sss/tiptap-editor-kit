import { mergeAttributes, Node } from '@tiptap/core';

const DEFAULT_CALLOUT_BORDER_COLOR = '#3b82f6';
const DEFAULT_CALLOUT_BACKGROUND_COLOR = 'rgba(59, 130, 246, 0.1)';

function sanitizeCssColor(value: unknown, fallback: string) {
  if (typeof value !== 'string') return fallback;

  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 80 || /[;{}]/.test(trimmed) || /url\s*\(/i.test(trimmed)) {
    return fallback;
  }

  if (typeof CSS !== 'undefined' && CSS.supports('color', trimmed)) return trimmed;

  if (/^#[0-9a-f]{3,8}$/i.test(trimmed)) return trimmed;
  if (/^(rgb|rgba|hsl|hsla)\([0-9.,%\s-]+\)$/i.test(trimmed)) return trimmed;

  return fallback;
}

export const Callout = Node.create({
  name: 'callout',
  group: 'block',
  content: 'block+',
  defining: true,

  addAttributes() {
    return {
      borderColor: {
        default: DEFAULT_CALLOUT_BORDER_COLOR,
        parseHTML: (element) => sanitizeCssColor(element.getAttribute('data-border-color'), DEFAULT_CALLOUT_BORDER_COLOR),
      },
      backgroundColor: {
        default: DEFAULT_CALLOUT_BACKGROUND_COLOR,
        parseHTML: (element) => sanitizeCssColor(element.getAttribute('data-background-color'), DEFAULT_CALLOUT_BACKGROUND_COLOR),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-editor-callout]' }];
  },

  renderHTML({ HTMLAttributes }) {
    const borderColor = sanitizeCssColor(HTMLAttributes.borderColor, DEFAULT_CALLOUT_BORDER_COLOR);
    const backgroundColor = sanitizeCssColor(HTMLAttributes.backgroundColor, DEFAULT_CALLOUT_BACKGROUND_COLOR);
    const { borderColor: _borderColor, backgroundColor: _backgroundColor, style, class: className, ...restAttributes } = HTMLAttributes;

    return [
      'div',
      mergeAttributes(restAttributes, {
        'data-editor-callout': '',
        'data-border-color': borderColor,
        'data-background-color': backgroundColor,
        class: ['tiptap-editor-callout', className].filter(Boolean).join(' '),
        style: [
          `--editor-callout-border-color: ${borderColor}`,
          `--editor-callout-background-color: ${backgroundColor}`,
          style,
        ]
          .filter(Boolean)
          .join('; '),
      }),
      0,
    ];
  },
});
