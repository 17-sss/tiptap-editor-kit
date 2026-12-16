// Lowlight decorates the editing view. Reuse its resolved colors, including
// consumer overrides, without exporting node views, controls or arbitrary HTML.
function syntaxToken(doc: Document, source: HTMLElement, classes: string) {
  const span = doc.createElement('span');
  span.className = classes;
  const style = getComputedStyle(source);
  span.style.color = style.color;
  if (style.backgroundColor !== 'rgba(0, 0, 0, 0)') span.style.backgroundColor = style.backgroundColor;
  if (style.fontStyle !== 'normal') span.style.fontStyle = style.fontStyle;
  if (style.fontWeight !== '400') span.style.fontWeight = style.fontWeight;
  return span;
}

export function styleDocumentCode(content: HTMLElement, editor: HTMLElement) {
  const doc = content.ownerDocument;
  const tokens = new Map<string, HTMLSpanElement>();
  const blocks = editor.querySelectorAll('pre > code[data-node-view-content]');
  content.querySelectorAll('pre > code').forEach((code, index) => {
    const source = blocks[index];
    // The document snapshot is authoritative even while a React view updates.
    if (!source || source.textContent !== code.textContent || source.closest('.tiptap-mermaid-source')) return;
    if (!source.querySelector('span[class*="hljs-"]')) return;

    const output = doc.createDocumentFragment();
    const walker = editor.ownerDocument.createTreeWalker(source, NodeFilter.SHOW_TEXT);
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
      const parent = text.parentElement!;
      const classes = Array.from(parent.classList).filter(name => /^hljs-[\w-]+$/.test(name)).join(' ');
      if (!classes) {
        output.append(text.nodeValue!);
        continue;
      }
      const key = parent.className;
      let token = tokens.get(key);
      if (!token) {
        token = syntaxToken(doc, parent, classes);
        tokens.set(key, token);
      }
      const span = token.cloneNode();
      span.textContent = text.nodeValue;
      output.append(span);
    }
    code.replaceChildren(output);
  });
}
