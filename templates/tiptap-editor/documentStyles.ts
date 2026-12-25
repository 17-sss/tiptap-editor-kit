import {getTiptapDynamicValues} from './palette';

const darkBacking = '#273445';
const minInkContrast = 3;

// A saved file has semantic HTML, not the editor's React node views. Keep the
// rules independent of the consumer's CSS loader and its other stylesheets.
const documentStyles = String.raw`
* { box-sizing: border-box }
body {
  --font: var(--tiptap-editor-font-scale, 1);
  --gap: var(--tiptap-editor-spacing-scale, 1);
  --size: var(--tiptap-editor-component-scale, 1);
  margin: 0 auto;
  max-width: 69rem;
  padding: calc(1.5rem * var(--gap));
  color: var(--tiptap-fg);
  font: calc(.9375rem * var(--font))/1.6 var(--tiptap-editor-font-family, system-ui, sans-serif);
  font-variant-ligatures: none;
  overflow-wrap: anywhere;
  white-space: break-spaces;
}
h1,h2,h3,h4,h5,h6 { font-weight: 800; line-height: 1.25 }
h1,h2 {
  color: var(--tiptap-heading);
  margin: calc(2rem * var(--gap)) 0 calc(1rem * var(--gap));
  padding-bottom: calc(.5rem * var(--gap));
  border-bottom: calc(2px * var(--size)) solid var(--tiptap-heading-border-secondary);
  font-size: calc(1.75rem * var(--font));
}
h1 {
  margin: calc(2.5rem * var(--gap)) 0 calc(1.5rem * var(--gap));
  padding-bottom: calc(1rem * var(--gap));
  border-bottom: calc(3px * var(--size)) solid var(--tiptap-heading-border-primary);
  font-size: calc(2rem * var(--font));
}
h3 { margin: calc(1.5rem * var(--gap)) 0 calc(1rem * var(--gap)); color: var(--tiptap-heading-secondary); font-size: calc(1.5rem * var(--font)) }
h4 { margin: calc(1.25rem * var(--gap)) 0 calc(.75rem * var(--gap)); color: var(--tiptap-heading-tertiary); font-size: calc(1.25rem * var(--font)) }
h5 { margin: calc(1rem * var(--gap)) 0 calc(.5rem * var(--gap)); color: var(--tiptap-heading-quaternary); font-size: calc(1.125rem * var(--font)) }
h6 { margin: calc(1rem * var(--gap)) 0 calc(.5rem * var(--gap)); color: var(--tiptap-heading-quinary); font-size: calc(1rem * var(--font)) }
p { margin: calc(.5rem * var(--gap)) 0; font-size: calc(1.0625rem * var(--font)); line-height: 1.75 }
:is(p,h1,h2,h3,h4,h5,h6):is(:empty,:has(> br:last-child))::after { content: "\200b" }
a { color: var(--tiptap-link); font-weight: 500; text-decoration: none }
a:hover, a:has(mark[data-ink]) { text-decoration: underline }
strong { color: var(--tiptap-strong-text) }
em { color: var(--tiptap-em-text) }
mark { padding: 0 calc(2px * var(--gap)); border-radius: calc(2px * var(--size)) }
[data-ink-bg] { background-color: white; border-radius: 2px }
[data-ink-bg=dark] { background-color: ${darkBacking} }
mark[data-ink-bg=light] { background-color: white !important }
hr { margin: calc(.75rem * var(--gap)) 0; height: calc(2px * var(--size)); border: 0; background: var(--tiptap-hr-bg) }

ul,ol { margin: calc(.75rem * var(--gap)) 0; padding-left: calc(1.125rem * var(--gap)) }
li { margin: calc(.125rem * var(--gap)) 0; line-height: 1.75 }
li::marker { color: var(--tiptap-list-marker); font-weight: 700 }
li p,table p { margin-bottom: 0 }
ul[data-type=taskList] { padding-left: 0 }
ul[data-type=taskList] > li {
  display: flex; list-style: none; align-items: flex-start;
  gap: calc(.5rem * var(--gap)); padding: calc(.125rem * var(--gap)) 0;
}
ul[data-type=taskList] > li > label {
  display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;
  font-size: calc(1.0625rem * var(--font)); min-height: 1lh;
}
ul[data-type=taskList] > li > div { flex: 1; min-width: 0 }
input[type=checkbox] {
  appearance: none; position: relative; flex-shrink: 0; margin: 0;
  width: calc(1.125rem * var(--size)); height: calc(1.125rem * var(--size));
  border: calc(2px * var(--size)) solid var(--tiptap-control-active-fg);
  border-radius: calc(9999px * var(--size));
}
input:checked { background-color: var(--tiptap-control-active-fg) }
input:checked::after {
  content: ""; position: absolute; left: 50%; top: 45%;
  width: calc(.375rem * var(--size)); height: calc(.625rem * var(--size));
  border: solid var(--tiptap-bg); border-width: 0 calc(2px * var(--size)) calc(2px * var(--size)) 0;
  transform: translate(-50%, -50%) rotate(45deg);
}

blockquote {
  position: relative;
  margin: calc(.75rem * var(--gap)) 0; padding: calc(.375rem * var(--gap)) calc(.875rem * var(--gap));
  border-left: calc(4px * var(--size)) solid var(--tiptap-blockquote-border);
  border-radius: 0 calc(.25rem * var(--size)) calc(.25rem * var(--size)) 0;
  background: var(--tiptap-blockquote-bg); color: var(--tiptap-fg);
  box-shadow: var(--tiptap-blockquote-shadow); font-style: italic;
}
blockquote p { margin: calc(.375rem * var(--gap)) 0; font-size: calc(1rem * var(--font)) }
blockquote strong { color: var(--tiptap-blockquote-strong); font-style: normal }
[data-experimental] blockquote::before {
  content: "\201C"; position: absolute; opacity: .2;
  top: calc(-.5rem * var(--gap)); left: calc(.5rem * var(--gap));
  color: var(--tiptap-blockquote-border); font-family: Georgia, serif; font-size: calc(3rem * var(--font));
}
callout,emphasize-box {
  display: block; margin: calc(.5rem * var(--gap)) 0;
  padding: calc(.5rem * var(--gap)) calc(1rem * var(--gap));
  border: var(--tiptap-callout-border-width, 1px) solid var(--tiptap-callout-border-color, var(--tiptap-blockquote-border));
  border-radius: .5rem; background: var(--tiptap-callout-background-color, var(--tiptap-control-active-bg));
  color: var(--tiptap-fg); line-height: 1.3;
}
details {
  margin: calc(.75rem * var(--gap)) 0;
  border: calc(1px * var(--size)) solid var(--tiptap-details-border, var(--tiptap-border));
  border-radius: calc(.5rem * var(--size));
  overflow: hidden;
}
details > summary {
  position: relative; list-style: none; cursor: pointer;
  padding: calc(.625rem * var(--gap)) calc(.875rem * var(--gap)) calc(.625rem * var(--gap)) calc(2rem * var(--gap));
  background: rgba(127, 140, 154, 0.12);
  color: var(--tiptap-heading); font-weight: 700;
  font-size: calc(1rem * var(--font)); line-height: 1.5;
}
details > summary::-webkit-details-marker { display: none }
details > summary:is(:empty, :has(> br:last-child))::after { content: "\200b" }
details > summary::before {
  content: ""; position: absolute; left: calc(.875rem * var(--gap)); top: 50%;
  width: calc(.45rem * var(--size)); height: calc(.45rem * var(--size));
  border-right: calc(2px * var(--size)) solid var(--tiptap-details-marker, var(--tiptap-list-marker));
  border-bottom: calc(2px * var(--size)) solid var(--tiptap-details-marker, var(--tiptap-list-marker));
  transform: translateY(-50%) rotate(-45deg);
  transition: transform 160ms ease;
}
details[open] > summary::before { transform: translateY(-65%) rotate(45deg) }
details[open] > summary { border-bottom: calc(1px * var(--size)) solid var(--tiptap-details-border, var(--tiptap-border)) }
details > summary:focus-visible { outline: calc(2px * var(--size)) solid var(--tiptap-focus); outline-offset: calc(-2px * var(--gap)) }
details > :not(summary) { margin-left: calc(.875rem * var(--gap)); margin-right: calc(.875rem * var(--gap)) }
details > summary + * { margin-top: calc(.75rem * var(--gap)) }
details > :last-child:not(summary) { margin-bottom: calc(.75rem * var(--gap)) }

img { max-width: 100%; border-radius: calc(.375rem * var(--size)); box-shadow: var(--tiptap-img-shadow) }
img[width], img[data-tiptap-inline-image] { height: auto }
img:where(:not([data-tiptap-inline-image])) {
  display: block; object-fit: contain; margin: calc(.75rem * var(--gap)) auto calc(.75rem * var(--gap)) 0;
}
[data-table] {
  width: fit-content; max-width: 100%; overflow-x: auto; overscroll-behavior-x: contain;
  margin: 0 auto calc(1.5rem * var(--gap)) 0;
  border-radius: calc(.5rem * var(--size)); box-shadow: var(--tiptap-table-shadow);
}
[data-align=center] { margin-left: auto }
[data-align=right] { margin-left: auto; margin-right: 0 }
[data-table][data-align=justify], [data-align=justify] > table { width: 100% }
table { border-collapse: collapse; text-align: left; background: var(--tiptap-content-bg); color: var(--tiptap-fg) }
th,td { padding: calc(1rem * var(--gap)) calc(1.25rem * var(--gap)); text-align: left }
th { font-weight: 600; white-space: nowrap }
td {
  min-width: calc(5rem * var(--size)); vertical-align: top;
  padding-block: calc(.75rem * var(--gap));
  border-bottom: calc(1px * var(--size)) solid var(--tiptap-table-border);
}
thead,tbody > tr:first-child:has(th),
[data-experimental] :is(thead,tbody > tr:first-child) th { background: var(--tiptap-table-bg); color: var(--tiptap-table-text) }
tbody > tr:nth-child(even) { background: var(--tiptap-table-row-even) }
td code:not(pre code) { background-color: var(--tiptap-table-inline-code-bg); padding-inline: calc(.375rem * var(--gap)); white-space: nowrap }

/* The highlight mark sets color: inherit inline. */
[data-ink=light] { color: white !important }
[data-ink=dark] { color: #111 !important }
:where(thead,tbody > tr:first-child) th :is(strong,em,h1,h2,h3,h4,h5,h6),
[data-ink] :is(strong,em,h1,h2,h3,h4,h5,h6),
span[style*="color"] :is(strong,em) { color: inherit }
body:not([data-dark]) :where(thead,tbody > tr:first-child) th a,
callout[data-ink] a { color: inherit; text-decoration: underline }

code {
  font-size: calc(.875rem * var(--font)); font-family: var(--tiptap-editor-monospace, monospace);
  color: var(--tiptap-code-text); background: var(--tiptap-code-bg);
  padding: calc(3px * var(--gap)) calc(.5rem * var(--gap));
  border: calc(1px * var(--size)) solid var(--tiptap-code-border); border-radius: calc(.25rem * var(--size));
}
pre {
  margin: calc(.75rem * var(--gap)) 0; border-radius: calc(.375rem * var(--size));
  background: var(--tiptap-pre-bg); box-shadow: var(--tiptap-pre-shadow);
}
pre code {
  display: block; padding: calc(.625rem * var(--gap)) calc(.875rem * var(--gap)); overflow-x: auto;
  white-space: pre-wrap; border: none; background: transparent; color: var(--tiptap-pre-code-text);
  font-size: calc(.9375rem * var(--font)); line-height: 1.5;
}
pre[data-diagram] { background: var(--tiptap-mermaid-preview-bg); padding: calc(1rem * var(--gap)) }
pre[data-diagram] > code { display: none }
pre[data-diagram] > img { margin: auto; box-shadow: none; border-radius: 0 }
[data-type=block-math] { overflow-x: auto; margin-block: 8px; padding: 4px }
[data-type=inline-math] { display: inline-block; max-width: 100%; overflow-x: auto; vertical-align: middle }

:is(h1,h2,h3,h4,h5,h6,p,ul,ol,blockquote,pre,[data-table],callout,emphasize-box,details):first-child { margin-top: 0 }
[data-compact] :is(h1,h2,h3,h4,h5,h6,p,ul,ol,blockquote,pre,[data-table],details) { margin-block: 0 }
@media (max-width: 768px) {
  body { padding: calc(1rem * var(--gap)) }
  h1 { font-size: calc(1.75rem * var(--font)) }
  h2 { font-size: calc(1.5rem * var(--font)) }
  table { font-size: calc(.875rem * var(--font)) }
  th,td { padding: calc(.5rem * var(--gap)) calc(.75rem * var(--gap)) }
  td code:not(pre code) { display: block; max-width: calc(12.5rem * var(--size)); overflow-x: auto; white-space: pre-wrap }
}
`;

const styleTokens = new Set(documentStyles.match(/--tiptap-[a-z-]+/g));
const paperTokens = new Set([
  '--tiptap-fg', '--tiptap-strong-text', '--tiptap-em-text', '--tiptap-link', '--tiptap-heading',
  '--tiptap-heading-secondary', '--tiptap-heading-tertiary', '--tiptap-heading-quaternary', '--tiptap-heading-quinary',
]);

export function styleDocument(doc: Document, editor: HTMLElement) {
  const style = doc.createElement('style');
  style.textContent = documentStyles;

  const classes = editor.closest('.tiptap-editor-content')?.classList;
  if (classes?.contains('tiptap-editor-content--disable-default-margin')) doc.body.dataset.compact = '';
  if (classes?.contains('tiptap-editor-content--experimental-style')) doc.body.dataset.experimental = '';
  const resolved = getComputedStyle(editor);
  const dark = editor.closest('.tiptap-editor-root')?.getAttribute('data-theme') === 'dark';
  if (dark) {
    doc.body.dataset.dark = '';
    const ink = Array.from(paperTokens, key => `${key}:var(${key}-surface)`).join(';');
    style.textContent += `\nblockquote,callout,emphasize-box,table { ${ink} }`;
  }
  doc.head.append(style);
  const light = getTiptapDynamicValues('light') as Record<string, string>;
  // Keep the page transparent, pairing dark colors only with their own
  // backgrounds. Never copy the app's stylesheets or unrelated variables.
  for (const key of styleTokens) {
    const value = resolved.getPropertyValue(key) || light[key];
    if (dark && paperTokens.has(key)) {
      doc.body.style.setProperty(key + '-surface', value);
      doc.body.style.setProperty(key, light[key]);
    } else if (value) doc.body.style.setProperty(key, value);
  }
}

function textSurface(node: HTMLElement) {
  const surface = node.parentElement?.closest<HTMLElement>('[data-ink-bg],callout,emphasize-box,blockquote,tr');
  if (!surface) return '#fff';
  if (surface.dataset.inkBg) return surface.dataset.inkBg === 'dark' ? darkBacking : '#fff';
  if (surface.dataset.backgroundColor) return surface.dataset.backgroundColor;

  const {style} = node.ownerDocument.body;
  const token = (name: string) => style.getPropertyValue('--tiptap-' + name).trim();
  if (surface.matches('callout,emphasize-box')) return token('callout-background-color') || token('control-active-bg');
  const header = surface.matches('thead > tr, tbody > tr:first-child:has(th)');
  if (!header && surface.matches('tr')) {
    return token(surface.matches('tr:nth-child(even)') ? 'table-row-even' : 'content-bg');
  }
  return token(header ? 'table-bg' : 'blockquote-bg');
}

function surfaceColors(background: string) {
  if (!/gradient\(/i.test(background)) return [background];
  // Theme tokens may use hex, named or functional colors and optional stop positions.
  const args = background.slice(background.indexOf('(') + 1);
  const tokens = args.match(/#[\da-f]+\b|[a-z][\w-]*\([^()]*\)|[a-z]+/gi);
  const colors = tokens?.filter(value => CSS.supports('color', value));
  return colors?.length ? colors : ['#fff', '#000'];
}

// Composite the colors in paint order without adding document content to the live page.
function luminance(context: CanvasRenderingContext2D, layers: string[]) {
  context.clearRect(0, 0, 1, 1);
  for (const color of layers) {
    context.fillStyle = '#000';
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);
  }
  const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
  const linear = (v: number) => v <= 10 ? v / 3294.6 : ((v / 255 + .055) / 1.055) ** 2.4;
  return .2126 * linear(r) + .7152 * linear(g) + .0722 * linear(b);
}

function styleDocumentColors(content: HTMLElement) {
  const nodes = content.querySelectorAll<HTMLElement>('span[style],mark[style],callout[data-background-color]');
  if (!nodes.length) return;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const context = canvas.getContext('2d', {willReadFrequently: true});
  if (!context) return;
  const colors = new Map<string, number>();
  const brightness = (...layers: string[]) => {
    const key = layers.join('\0');
    if (!colors.has(key)) colors.set(key, luminance(context, layers));
    return colors.get(key)!;
  };
  const contrast = (surfaces: string[], ink: string, tint = 'transparent') => {
    let min = Infinity;
    let max = 0;
    for (const surface of surfaces) {
      const bg = brightness('#fff', surface, tint);
      const fg = brightness('#fff', surface, tint, ink);
      const ratio = (fg + .05) / (bg + .05);
      min = Math.min(min, ratio);
      max = Math.max(max, ratio);
    }
    // Ink darker at one stop and lighter at another disappears somewhere between them.
    return min >= 1 ? min : max <= 1 ? 1 / max : 1;
  };
  const backgrounds = new Map<string, string[]>();
  for (const node of nodes) {
    const surface = textSurface(node);
    if (!backgrounds.has(surface)) backgrounds.set(surface, surfaceColors(surface));
    let surfaces = backgrounds.get(surface)!;
    if (node.matches('span')) {
      const ink = node.style.color;
      if (!ink || node.closest('mark')) continue;
      // Keep the author's ink. Add a backing only where it improves contrast.
      const current = contrast(surfaces, ink);
      if (current < minInkContrast) {
        const light = contrast(['#fff'], ink);
        const dark = contrast([darkBacking], ink);
        if (Math.max(light, dark) > current) node.dataset.inkBg = light > dark ? 'light' : 'dark';
      }
      continue;
    }
    const color = node.dataset.backgroundColor || node.style.backgroundColor;
    if (!color) continue;
    const needsDarkInk = (bg: string) => brightness('#fff', bg, color) > .18;
    let darkInk = needsDarkInk(surfaces[0]);
    if (surfaces.length > 1 && node.matches('mark') && surfaces.some(bg => needsDarkInk(bg) !== darkInk)) {
      // Composite the same translucent tint over paper. Keep the original inline color for import.
      node.dataset.inkBg = 'light';
      node.style.backgroundImage = `linear-gradient(${color}, ${color})`;
      surfaces = ['#fff'];
      darkInk = needsDarkInk('#fff');
    }
    // Preserve an explicit foreground when it is legible on the highlight.
    // Change only the display CSS, leaving the marks intact for reopening.
    const foreground = node.closest<HTMLSpanElement>('span[style]')?.style.color;
    if (foreground && contrast(surfaces, foreground, color) >= minInkContrast) continue;
    node.dataset.ink = darkInk ? 'dark' : 'light';
  }
}

export function styleDocumentBlocks(content: HTMLElement, tableLabel?: string) {
  for (const table of content.querySelectorAll('table')) {
    // Tiptap emits the alignment instead of the overall width when a table
    // has a text-align style. The colgroup still contains the pixel sizes.
    if (!table.style.width && !table.style.minWidth) {
      const columns = Array.from(table.querySelectorAll<HTMLTableColElement>(':scope > colgroup > col'));
      const width = columns.reduce((sum, {style}) => sum + parseFloat(style.width || style.minWidth), 0);
      if (width > 0) {
        const property = columns.every(col => col.style.width) ? 'width' : 'minWidth';
        table.style[property] = width + 'px';
      }
    }
    const wrapper = content.ownerDocument.createElement('div');
    wrapper.dataset.table = '';
    wrapper.dataset.align = table.style.textAlign;
    wrapper.tabIndex = 0;
    if (tableLabel) {
      wrapper.setAttribute('role', 'region');
      wrapper.setAttribute('aria-label', tableLabel);
    }
    table.replaceWith(wrapper);
    wrapper.append(table);
  }
  for (const image of content.querySelectorAll('img')) {
    if (image.style.textAlign) image.dataset.align = image.style.textAlign;
    // Scale the authored resize box on narrow pages, even if its aspect differs from the source.
    const width = Number(image.getAttribute('width'));
    const height = Number(image.getAttribute('height'));
    if (width > 0 && height > 0 && !image.hasAttribute('data-tiptap-inline-image')) {
      image.style.aspectRatio = width + ' / ' + height;
    }
  }
  for (const input of content.querySelectorAll<HTMLInputElement>('input[type=checkbox]')) input.disabled = true;

  styleDocumentColors(content);
}
