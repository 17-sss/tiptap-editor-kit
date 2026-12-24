import createDOMPurify from 'dompurify';

// Mermaid registers hooks on the shared DOMPurify instance when it renders.
const documentPurifier = createDOMPurify();
const anchorPrefix = 'tiptap-heading-';
const anchorMarker = 'data-tiptap-anchor';

function isReservedHeadingId(id: string) {
  return documentPurifier.isSupported && /^[\w$]+$/.test(id) && !documentPurifier.isValidAttribute('h1', 'id', id);
}

// Give imported headings a safe DOM id before the sanitizer checks their attributes.
// Never opt other ids, names or URLs out of normal validation.
if (documentPurifier.isSupported) {
  documentPurifier.addHook('beforeSanitizeAttributes', node => {
    if (!(node instanceof HTMLHeadingElement)) return;
    const id = node.id.trim();
    if (isReservedHeadingId(id)) {
      node.id = anchorPrefix + id;
      node.setAttribute(anchorMarker, '');
    }
  });
}

export function decodeFragment(fragment: string) {
  try {
    return decodeURIComponent(fragment);
  } catch {
    return fragment;
  }
}

export function needsAnchorAlias(name: 'id' | 'href', value: unknown) {
  if (typeof value !== 'string' || (name === 'href' && !value.startsWith('#'))) return false;
  const id = name === 'href' ? decodeFragment(value.slice(1)) : value;
  return id.startsWith(anchorPrefix) || isReservedHeadingId(id);
}

// Keep the author's id and exact URL encoding in the model. Escape the prefix
// itself so a real heading named "tiptap-heading-title" can coexist with "title".
export function headingAnchor(name: 'id' | 'href') {
  const start = name === 'href' ? '#' : '';
  return {
    parseHTML(element: HTMLElement) {
      const value = element.getAttribute(name);
      return value?.startsWith(start + anchorPrefix) && element.hasAttribute(anchorMarker)
        ? start + value.slice(start.length + anchorPrefix.length)
        : value;
    },
    renderHTML(attrs: Record<string, unknown>) {
      const value = attrs[name];
      return typeof value === 'string' && needsAnchorAlias(name, value)
        ? {[name]: start + anchorPrefix + value.slice(start.length), [anchorMarker]: ''}
        : {[name]: value};
    },
  };
}

export function headingDomId(id: string) {
  return needsAnchorAlias('id', id) ? anchorPrefix + id : id;
}

// Resolve only links to headings in this document. Other fragments can be app routes.
export function resolveHeadingLinks(root: Element, ids: Set<string>) {
  for (const link of root.querySelectorAll('a[href^="#"]')) {
    const href = link.getAttribute('href')!;
    const id = headingDomId(decodeFragment(href.slice(1)));
    if (!ids.has(id)) continue;
    if (needsAnchorAlias('href', href)) {
      link.setAttribute('href', '#' + anchorPrefix + href.slice(1));
      link.setAttribute(anchorMarker, '');
    }
    if (link.getAttribute('target') === '_blank') link.removeAttribute('target');
  }
}

export function sanitizeDocumentHtml(source: string) {
  const fragment = documentPurifier.sanitize(source, {
    USE_PROFILES: {html: true},
    ADD_TAGS: ['callout', 'emphasize-box'],
    ADD_ATTR: ['target', 'colwidth'],
    FORBID_TAGS: ['style', 'form', 'title'],
    RETURN_DOM_FRAGMENT: true,
  });
  if (!fragment) throw new Error('Could not sanitize the HTML document.');
  for (const link of fragment.querySelectorAll<HTMLAnchorElement>('a[target="_blank" i]')) {
    link.relList.add('noopener', 'noreferrer');
  }
  // ProseMirror stores one pixel width per spanned column in a single attribute.
  for (const cell of fragment.querySelectorAll('[colwidth]')) {
    const widths = cell.getAttribute('colwidth')!.split(',');
    if (!(cell instanceof HTMLTableCellElement) || widths.length !== cell.colSpan ||
        widths.some((width) => !/^\d+$/.test(width) || !Number.isSafeInteger(Number(width)))) {
      cell.removeAttribute('colwidth');
    }
  }
  return fragment;
}
