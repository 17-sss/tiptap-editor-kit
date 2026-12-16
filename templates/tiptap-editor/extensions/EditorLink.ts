import type {Attributes, MarkdownParseHelpers, MarkdownToken} from '@tiptap/core';
import {Link} from '@tiptap/extension-link';
import {Plugin} from '@tiptap/pm/state';

import {decodeFragment, headingAnchor} from '../documentHtml';
import {isSafeHref} from '../functions';
import {decodeMarkdownEntities, renderMarkdownDestination} from '../markdown';

function parseLinkLabel({raw, text, tokens}: MarkdownToken, helpers: MarkdownParseHelpers) {
  // Marked unescapes brackets in the outer label before tokenizing its nested image.
  if (helpers.tokenizeInline && raw?.startsWith('[') && text?.includes('![') && /\\[\[\]]/.test(raw)) {
    let end = 1;
    for (const character of text) {
      if (raw[end] === '\\' && (raw[end + 1] === '[' || raw[end + 1] === ']')) end += 1;
      if (!raw.startsWith(character, end)) break;
      end += character.length;
    }
    const label = raw.slice(1, end);
    if (raw[end] === ']' && label.replace(/\\([\[\]])/g, '$1') === text) {
      return helpers.parseInline(helpers.tokenizeInline(label));
    }
  }
  return helpers.parseInline(tokens ?? []);
}

function linkedHeading(root: HTMLElement, event: MouseEvent) {
  if (event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const link = event.target instanceof Element && event.target.closest('a[href^="#"]');
  if (!link || !root.contains(link)) return;
  const fragment = link.getAttribute('href')?.slice(1);
  if (!fragment) return;
  const id = decodeFragment(fragment);
  // Several editors on the same page may have a heading with the same id.
  const target = root.querySelector(`#${CSS.escape(id)}`);
  return target?.matches('h1,h2,h3,h4,h5,h6') ? target : undefined;
}

export const EditorLink = Link.extend({
  addAttributes() {
    const attributes: Attributes = this.parent?.() ?? {};
    return {...attributes, href: {...attributes.href, ...headingAnchor('href')}};
  },

  addProseMirrorPlugins() {
    const plugins = this.parent?.() ?? [];
    if (!this.options.openOnClick) return plugins;
    return [
      new Plugin({
        props: {
          // Claim the click before the editable link plugin calls window.open().
          handleClick: (view, _pos, event) => Boolean(linkedHeading(view.dom, event)),
          handleDOMEvents: {
            click(view, event) {
              const target = linkedHeading(view.dom, event);
              if (!target) return false;
              event.preventDefault();
              target.scrollIntoView({block: 'start'});
              return true;
            },
          },
        },
      }),
      ...plugins,
    ];
  },

  renderHTML(props) {
    // Standalone HTML can follow a fragment without the editor or a new tab.
    const attrs = props.HTMLAttributes;
    if (typeof attrs.href === 'string' && attrs.href.startsWith('#') && attrs.target === '_blank') {
      return this.parent!({...props, HTMLAttributes: {...attrs, target: null}});
    }
    return this.parent!(props);
  },

  parseMarkdown(token, helpers) {
    const content = parseLinkLabel(token, helpers);
    const href = decodeMarkdownEntities(token.href ?? '');
    const {protocols, defaultProtocol, isAllowedUri} = this.options;
    const defaultValidate = (url: string) => isSafeHref(url, protocols);
    if (!defaultValidate(href) || !isAllowedUri(href, {protocols, defaultProtocol, defaultValidate})) return content;

    const link = {type: 'link', attrs: {href, title: token.title ? decodeMarkdownEntities(token.title) : null}};
    // The same link covers text and inline atoms, including any URL inside the label.
    return content.map((node) => {
      if (node.type !== 'text' && node.type !== 'image' && node.type !== 'inlineImage' && node.type !== 'inlineMath') return node;
      return {...node, marks: [...(node.marks ?? []).filter(({type}) => type !== 'link'), link]};
    });
  },

  renderMarkdown(node, helpers) {
    const label = helpers.renderChildren(node);
    const {href = '', title} = node.attrs ?? {};
    return `[${label}](${renderMarkdownDestination(href, title)})`;
  },
});
