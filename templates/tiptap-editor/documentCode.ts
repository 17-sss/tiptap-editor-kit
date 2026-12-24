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

function addDiagram(code: Element, block: Element) {
  const preview = block.querySelector<HTMLElement>('.tiptap-mermaid-preview');
  const source = code.textContent?.trim();
  // While Mermaid is rendering, the visible SVG can still belong to a previous edit.
  if (!source || preview?.dataset.mermaidSource !== source) return;
  const svg = preview.querySelector('svg');
  if (!svg) return;

  // An image keeps the SVG's styles and IDs isolated from the HTML document.
  // Use srcset alone so the editor's img[src] rules only import authored images.
  const image = code.ownerDocument.createElement('img');
  image.srcset = 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
  image.alt = svg.querySelector('title')?.textContent || source;
  if (svg.viewBox.baseVal.width > 0) image.width = Math.ceil(svg.viewBox.baseVal.width);
  const pre = code.parentElement!;
  pre.dataset.diagram = '';
  const previewBackground = preview.style.backgroundColor;
  if (previewBackground) pre.style.background = getComputedStyle(preview).backgroundColor;
  code.after(image);
}

export function styleDocumentCode(content: HTMLElement, editor: HTMLElement) {
  const doc = content.ownerDocument;
  const tokens = new Map<string, HTMLSpanElement>();
  const blocks = editor.querySelectorAll('pre > code[data-node-view-content]');
  content.querySelectorAll('pre > code').forEach((code, index) => {
    const source = blocks[index];
    // The document snapshot is authoritative even while a React view updates.
    if (!source || source.textContent !== code.textContent) return;
    const diagram = source.closest('.tiptap-mermaid-block');
    const mermaid = Array.from(code.classList).some(name => name.toLowerCase() === 'language-mermaid');
    if (diagram || mermaid) {
      if (diagram && mermaid) addDiagram(code, diagram);
      return;
    }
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
