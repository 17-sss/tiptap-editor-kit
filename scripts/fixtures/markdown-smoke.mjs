import assert from 'node:assert/strict';

const source = '# Markdown document\r\n\r\nFirst line  \r\nsecond line and [docs][guide].\r\n\r\n[guide]: /guide';
const formulas = [
  '# Body math',
  '$MFT and $FILE_NAME. Price: $10 or $20. Math $x^2$, also \\(y+1\\).',
  '$$\n\\frac{a}{b}\n$$',
  '\\[z^2\\]',
  '`$inline$`',
  '```text\n$$ $& ~literal~\n```',
].join('\n\n');

const roundTripSource = [
  source,
  formulas,
  '| Name | Score |\n| --- | ---: |\n| Ada | 10 |',
  '- [x] Done\n- [ ] Next',
  '~~~bash\nprintf \'%s\' \'$& $$\'\n~~~',
].join('\n\n');

const snapshot = (editor) => editor.evaluate(({editor: instance}) => ({html: instance.getHTML(), json: instance.getJSON()}));

export const longMarkdown = Array.from({length: 640}, (_, index) => {
  if (index % 32 === 8) return `- [X] 완료 ${index}\n  - [ ] 하위\n  - [x] 완료\n- [ ] 대기`;
  if (index % 32 === 16) return `1. 목록 ${index}\n2. 다음\n   - [x] 선택\n   - [ ] 미선택`;
  return `일반 문단 ${index}에서 구조와 파싱을 검증합니다. Normal text for the editor.`;
}).join('\n\n');

async function checkLongMarkdown(editor) {
  const result = await editor.evaluate(async ({editor}, source) => {
    const {parseDocumentFile} = await import('/src/components/TiptapEditor/documentFiles.ts');
    // Probe the expensive operation directly instead of imposing a machine-specific time limit.
    let splits = 0;
    class Paragraph extends String {
      split(...args) {
        splits++;
        return super.split(...args);
      }
    }
    const tasks = editor.extensionManager.extensions.find(({name}) => name === 'taskList');
    tasks.config.markdownTokenizer.tokenize(new Paragraph(source), [], {});
    const {content} = parseDocumentFile(editor, 'markdown', source);
    const checked = (list) => list.content.map((item) => item.attrs.checked);
    return {
      splits,
      blocks: content.length,
      paragraphs: content.filter(({type}) => type === 'paragraph').length,
      tasks: content.filter(({type}) => type === 'taskList').map((list) => [
        checked(list), checked(list.content[0].content[1]),
      ]),
      ordered: content.filter(({type}) => type === 'orderedList').map((list) => checked(list.content[1].content[1])),
    };
  }, longMarkdown);
  assert.equal(result.splits, 0);
  assert.equal(result.blocks, 640);
  assert.equal(result.paragraphs, 600);
  assert.deepEqual(result.tasks, Array(20).fill([[true, false], [false, true]]));
  assert.deepEqual(result.ordered, Array(20).fill([true, false]));
}

const markdownRegressions = [
  ['empty task after bullets', '+ Item\n\n- [x] \n', [/data-type="taskList"/, /data-checked="true"/]],
  ['adjacent marked punctuation', '<em>?</em><s>!</s>', [/<em>\?<\/em><s>!<\/s>/]],
  ['continuous emphasis around tabbed code', '<samp data-tiptap-markdown-inline><strong>before <code>a&#9;b</code> after</strong></samp>',
    [/<strong>before <code>a\tb<\/code> after<\/strong>/]],
  ['tabs in nested code', '- Label\n\n  <pre data-tiptap-markdown-block><code class="language-js">a&#9;b</code></pre>',
    [/<code class="language-js">a\tb<\/code>/]],
  ['spaces on a blank line of quoted code', '> ~~~js\n> first\n>    \n> last\n> ~~~',
    [/first\n   \nlast/]],
  ['significant whitespace in headings and lists', '## Title&#32;\n\n- One&#9;two&#32;&#32;\n- <samp data-tiptap-markdown-inline><code>a&#9;b</code></samp>',
    [/<h2>Title <\/h2>/, /One\ttwo  <\/p>/, /<code>a\tb<\/code>/]],
  ['literal soft break after spaces', 'Before&#32;&#32;&#10;after', [/<p>Before  \nafter<\/p>/]],
  ['whitespace inside pipe tables', '| A | B |\n| --- | --- |\n| One&#32;&#32;two&#10;three | `a  b` |',
    [/One  two\nthree<\/p>/, /<code>a  b<\/code>/]],
  ['blank paragraphs around a task list', 'Before\n\n\n\n- [x] Item\n\n\n\nAfter',
    [/<p>Before<\/p><p><\/p><ul/, /<\/ul><p><\/p><p>After<\/p>/]],
  ['empty blockquote and multiline list item', '# Start\n\n>\n\n-\n  List text\n\nEnd', [/^<h1>Start<\/h1>/, /<blockquote>/, /<li><p>List text<\/p><\/li>/, /<p>End<\/p>/]],
  ['headings and code in ordered lists', '0. # Heading\n\n   ```bash\n   npm run dev\n   ```\n\n1. Next', [/<ol start="0">/, /<h1>Heading<\/h1>/, />npm run dev<\/code>/, /<li><p>Next<\/p><\/li>/]],
  ['separate lists with identical items', '- First\n\n+ Second', [/<\/ul><ul>/]],
  ['thematic break inside list item', '- First\n- * * *', [/<li><p><\/p><hr><\/li>/]],
  ['indented text outside a list', '-    First\n\n  Outside', [/<\/ul><p>  Outside<\/p>/]],
  ['fenced sample with a literal closing fence', '~~~text\nStart\n```\nEnd\n~~~\n\nAfter', [/>Start\n```\nEnd<\/code>/, /<p>After<\/p>/]],
  ['fenced sample with blank lines and info', '```ts title="example.ts"\n\nfirst\n\n```', [/<code class="language-ts">\nfirst\n<\/code>/]],
  ['dedent every line of indented code', '   ```\n   first\n    second\n  third\n   ```\n\n  \tfourth\t\tend', [/>first\n second\nthird<\/code>/, />fourth\t\tend<\/code>/]],
  ['inline code with significant whitespace', 'A ` padded` and `padded ` and ` ` and `  ``  `.', [/<code> padded<\/code>/, /<code>padded <\/code>/, /<code> <\/code>/, /<code> `` <\/code>/]],
  ['italic, linked code', '<samp data-tiptap-markdown-inline><a href="/docs"><code><em>a | b</em></code></a></samp>', [/<a[^>]*href="\/docs"><code><em>a \| b<\/em><\/code><\/a>/]],
  ['styled spaces around nested extensions', '<strong>before <sup>2</sup> and <sub>2</sub> after</strong>', [/<strong>before <sup>2<\/sup> and <sub>2<\/sub> after<\/strong>/]],
  ['repeated inner emphasis', '시작<strong><em>한</em>두<em>세</em></strong>끝', [/<strong><em>한<\/em>두<em>세<\/em><\/strong>/]],
  ['crossing marks keep both spaces', '<samp data-tiptap-markdown-inline><strong>한 <em>두</em></strong><em> 세</em></samp>', [/<strong>한 <em>두<\/em><\/strong><em> 세<\/em>/]],
  ['nested emphasis interrupted by link', '<strong><em>가</em><a href="/page">나</a><em>다</em></strong>', [/href="\/page"/, /<em>다<\/em>/]],
  ['literal delimiters inside struck code', '<s><code>x `y` ~~</code></s>', [/<code><s>x `y` ~~<\/s><\/code>/]],
  ['resized block image', '<img src="/fixtures/image.png" width="65" height="50" alt="A &amp; B">\n\nAfter', [/alt="A &amp; B"/, /width="65"/, /height="50"/]],
  ['aligned paragraph and heading', '<p style="text-align: center">문단</p>\n\n<h2 style="text-align: right">제목</h2>', [/text-align: center/, /text-align: right/]],
  ['preserved block keeps spacing and link checks', '<p data-tiptap-markdown-block style="text-align:center">  앞  <a href="javascript:alert(1)">뒤</a>  </p>', [/>  앞  뒤  <\/p>/]],
  ['aligned block image', '<img src="/fixtures/image.png" style="text-align: right">\n\nAfter', [/text-align: right/]],
  ['cell alignment requires a whole table', '<table><tr><th>T</th></tr><tr><td><p style="text-align: right">내용</p></td></tr></table>\n\nEnd', [/text-align: right/]],
  ['headerless table without a phantom row', '<table><tr><td>첫 행</td></tr><tr><td>둘째</td></tr></table>\n\nEnd', [/<tr><td><p>첫 행/]],
  ['table with a side header and row span', '<table><tr><th rowspan="2">머리</th><td>A</td></tr><tr><td>B</td></tr></table>\n\nEnd', [/<th rowspan="2"/]],
  ['malformed column widths', '<table data-tiptap-markdown-block><tr><td colwidth="oops">A</td><td colwidth="1,2">B</td></tr></table>\n\nEnd', [/<td><p>A<\/p><\/td><td><p>B/]],
  ['inline HTML keeps link checks', '<samp data-tiptap-markdown-inline><a href="javascript:alert(1)">text</a></samp>', [/^<p>text<\/p>$/]],
  ['empty and multiline headings', '#\n\nMulti *line\nheading*\n===', [/<h1><\/h1>/, /<h1>Multi <em>line\nheading<\/em><\/h1>/]],
  ['invalid GFM table candidate is ordinary text', '| abc | def |\n| --- |\n| bar |', [/^<p>\| abc \| def \|\n\| --- \|\n\| bar \|<\/p>$/]],
  ['hard breaks ignore Markdown indentation but keep literal spaces', 'A  \n    B\\\n  &#32; C', [/<p>A<br>B<br>  C<\/p>/]],
  ['GFM table still handles escaped and code pipes', '| Text | Code |\n| :--- | ---: |\n| A \\| B | `A | B` |', [/<td style="text-align: left;"><p>A \| B<\/p><\/td>/, /<td style="text-align: right;"><p><code>A \| B<\/code>/]],
  ['literal multiline text does not become Markdown', 'A&#10;&#10;B\n\n&#9;not code\n\n&copy; &euro; &amp;euro; `&copy;`', [/<p>A\n\nB<\/p>/, /<p>\tnot code<\/p>/, /© € &amp;euro; <code>&amp;copy;<\/code>/]],
  ['named entities in destinations, titles, and image descriptions', '[Text](/f&ouml;&ouml; "&copy;")\n\n![Photo of **a city** &copy;](/p.png)', [/href="\/föö" title="©"/, /alt="Photo of a city ©"/]],
  ['adjacent, empty, nested, and fenced callouts', ':::callout\nFirst\n:::\n:::callout\n\n:::\n:::callout\n```text\n:::\n```\n\n:::callout\nNested\n:::\n\nTail\n:::\n\nAfter', [/<callout><p>First<\/p><\/callout><callout><p><\/p><\/callout>/, /<code class="language-text">:::<\/code>/, /<callout><p>Nested<\/p><\/callout><p>Tail<\/p><\/callout>/, /<p>After<\/p>/]],
  ['LaTeX containing a delimiter', 'Example: $\\verb|\\)|$ after.\n\n\\[\\text{price $5}\\]', [/data-latex="\\verb\|\\\)\|"/, /data-latex="\\text\{price \$5\}"/]],
];

export async function checkMarkdownRegressions(editor) {
  const cases = markdownRegressions.map(([name, input, patterns]) => [name, input, patterns.map(({source, flags}) => [source, flags])]);
  const failures = await editor.evaluate(async ({editor: instance}, fixtures) => {
    const {parseDocumentFile, serializeDocumentFile} = await import('/src/components/TiptapEditor/documentFiles.ts');
    const original = instance.getJSON();
    const setMarkdown = (text) => {
      instance.commands.setContent(parseDocumentFile(instance, 'markdown', text), {emitUpdate: false});
      return instance.getHTML();
    };
    try {
      return fixtures.flatMap(([name, input, patterns]) => {
        try {
          const before = setMarkdown(input);
          const misses = patterns.filter(([source, flags]) => !new RegExp(source, flags).test(before));
          const saved = serializeDocumentFile(instance, 'markdown', 'audit.md');
          const after = setMarkdown(saved);
          return misses.length || before !== after ? [{name, before, after, saved, misses}] : [];
        } catch (error) {
          return [{name, error: String(error)}];
        }
      });
    } finally {
      instance.commands.setContent(original, {emitUpdate: false});
    }
  }, cases);
  assert.deepEqual(failures, []);
}

async function checkDocumentCodecs(editor) {
  const result = await editor.evaluate(async ({editor: instance}) => {
    const {readDocumentFile, serializeDocumentFile, parseDocumentFile} = await import('/src/components/TiptapEditor/documentFiles.ts');
    const original = instance.getJSON();
    const roundTrips = {};
    for (const [format, fileName] of [['json', 'Notes.JSON'], ['html', 'Notes.htm'], ['markdown', 'Notes.markdown']]) {
      const source = serializeDocumentFile(instance, format, fileName);
      const loaded = await readDocumentFile(instance, new File(['\uFEFF', source], fileName));
      roundTrips[format] = loaded;
      if (format === 'html') {
        const standalone = new DOMParser().parseFromString(source, 'text/html');
        roundTrips.mathInHtml = standalone.querySelectorAll('math').length;
        roundTrips.title = standalone.title;
      }
    }
    const sanitized = parseDocumentFile(instance, 'html', '<h1>Imported</h1><callout><p>Note</p></callout><style>p{display:none}</style><iframe title="external"></iframe>');
    const adjacent = parseDocumentFile(instance, 'markdown', 'Inline \\(x^2\\)after \\(y\\)\\(z\\).');
    const reopenedAdjacent = instance.markdown.parse(instance.markdown.serialize(adjacent));
    const errors = [];
    for (const [name, content] of [['fake.png', '# Ignored'], ['invalid.json', '{"type":"paragraph"}'], ['broken.html', new Uint8Array([255])]]) {
      try {
        await readDocumentFile(instance, new File([content], name));
      } catch (error) {
        errors.push(error.name);
      }
    }
    return {original, roundTrips, sanitized, adjacent, reopenedAdjacent, errors};
  });
  assert.deepEqual(result.original.content.slice(-2).map((node) => node.type), ['codeBlock', 'paragraph']);
  const saved = {...result.original, content: result.original.content.slice(0, -1)};
  assert.deepEqual(result.roundTrips.json.content, saved);
  assert.deepEqual(result.roundTrips.html.content, saved);
  assert.equal(result.roundTrips.markdown.content.content.at(-1).type, 'codeBlock');
  assert.equal(result.roundTrips.mathInHtml, 4);
  assert.equal(result.roundTrips.title, 'Notes.htm');
  assert.deepEqual(result.sanitized.content.map((node) => node.type), ['heading', 'callout']);
  assert.deepEqual(result.reopenedAdjacent, result.adjacent);
  assert.equal(result.errors.length, 3);

  function* walk(node) {
    yield node;
    for (const child of node.content ?? []) yield* walk(child);
  }
  const markdownNodes = Array.from(walk(result.roundTrips.markdown.content));
  assert.deepEqual(markdownNodes.filter((node) => node.type.endsWith('Math')).map((node) => node.attrs.latex), ['x^2', 'y+1', '\\frac{a}{b}', 'z^2']);
  assert.deepEqual(markdownNodes.filter((node) => node.type === 'taskItem').map((node) => node.attrs.checked), [true, false]);
  assert.equal(markdownNodes.filter((node) => node.type === 'tableRow').length, 2);
  assert.equal(markdownNodes.filter((node) => node.type === 'hardBreak').length, 1);
  assert.ok(markdownNodes.some((node) => node.type === 'text' && node.text.includes('$MFT and $FILE_NAME. Price: $10 or $20.')));
  assert.ok(markdownNodes.some((node) => node.marks?.some((mark) => mark.type === 'link' && mark.attrs.href === '/guide')));
  assert.ok(markdownNodes.some((node) => node.type === 'codeBlock' && node.attrs.language === 'bash' && node.content[0].text === "printf '%s' '$& $$'"));
}

async function copyMarkdown(page, source) {
  const field = page.getByLabel('Markdown source', {exact: true});
  await field.fill(source);
  await field.press('ControlOrMeta+a');
  await field.press('ControlOrMeta+c');
  assert.equal((await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n'), source.replace(/\r\n/g, '\n'));
}

export async function dropFiles(target, files, offset) {
  await target.scrollIntoViewIfNeeded();
  return target.evaluate((element, {files, offset}) => {
    const transfer = new DataTransfer();
    for (const {name, source} of files) {
      const data = typeof source === 'string' ? source : new Uint8Array(source);
      transfer.items.add(new File([data], name));
    }
    let box = element.getBoundingClientRect();
    if (offset !== undefined && element.firstChild) {
      const range = document.createRange();
      range.setStart(element.firstChild, offset);
      range.collapse(true);
      box = range.getBoundingClientRect();
    }
    return !element.dispatchEvent(new DragEvent('drop', {
      bubbles: true, cancelable: true, dataTransfer: transfer,
      clientX: box.left + 1, clientY: box.top + box.height / 2,
    }));
  }, {files, offset});
}

async function verifyReopen(page, editor, expected) {
  // Saving must omit the typing paragraph. Reopening restores it for editing.
  assert.match(expected.html, /<\/pre><p><\/p>$/);
  const savedHtml = expected.html.replace(/<p><\/p>$/, '');
  await page.waitForFunction((html) => document.querySelector('[data-testid="markdown-html"]')?.textContent === html, savedHtml);
  assert.equal(await page.getByTestId('markdown-html').textContent(), savedHtml);
  assert.deepEqual(JSON.parse(await page.getByTestId('markdown-json').textContent()), {
    ...expected.json, content: expected.json.content.slice(0, -1),
  });
  await page.getByRole('button', {name: 'Save HTML and JSON'}).click();
  for (const format of ['HTML', 'JSON']) {
    await page.reload();
    await editor.getByText('Existing content').waitFor();
    await page.getByRole('button', {name: `Reopen ${format}`}).click();
    await editor.getByRole('heading', {name: 'Markdown document'}).waitFor();
    assert.deepEqual(await snapshot(editor), expected, `${format} reopened with different content`);
    assert.equal(await editor.locator('.tiptap-mathematics-render .katex math').count(), 4);
  }
}

async function checkPasteAndReopen(page, editor, fixture) {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], {origin: fixture.origin});
  async function newDocument() {
    await page.getByRole('button', {name: 'New blank document'}).click();
    await editor.getByRole('heading').first().waitFor({state: 'detached'});
    await editor.focus();
  }

  await newDocument();
  assert.equal(await dropFiles(editor.locator('p').first(), [{name: 'round-trip.md', source: roundTripSource}]), true);
  await editor.getByRole('heading', {name: 'Markdown document'}).waitFor();
  const imported = await snapshot(editor);
  assert.equal(await editor.getByRole('link', {name: 'docs'}).getAttribute('href'), '/guide');
  assert.equal(await editor.locator('p br:not(.ProseMirror-trailingBreak)').count(), 1);
  assert.equal(await editor.locator('table tr').count(), 2);
  const tasks = editor.getByRole('checkbox');
  assert.equal(await tasks.count(), 2);
  assert.equal(await tasks.nth(0).isChecked(), true);
  assert.equal(await tasks.nth(1).isChecked(), false);
  assert.equal(await editor.locator('pre code.language-bash').textContent(), "printf '%s' '$& $$'");
  await checkDocumentCodecs(editor);
  await verifyReopen(page, editor, imported);

  await newDocument();
  await copyMarkdown(page, roundTripSource);
  await editor.focus();
  await page.keyboard.press('ControlOrMeta+v');
  await editor.getByRole('heading', {name: 'Markdown document'}).waitFor();
  assert.deepEqual(await snapshot(editor), imported, 'file and native clipboard produced different documents');
  await verifyReopen(page, editor, imported);

  assert.equal(await page.getByRole('button', {name: 'Paste Markdown'}).count(), 0);

  // There may be no heading, list or inline mark for the paste detector.
  for (const html of [
    '<p style="text-align: center">가운데</p>',
    '<p style="text-align: right"></p>',
    '<p>앞</p><p></p><p></p><p>뒤</p>',
    '<p></p><p></p><p></p>',
    '<p>&nbsp;</p>',
  ]) {
    const {source, expected} = await editor.evaluate(({editor}, input) => {
      editor.commands.setContent(input);
      return {source: editor.getMarkdown(), expected: editor.getHTML()};
    }, html);
    await newDocument();
    await copyMarkdown(page, source);
    await editor.focus();
    await page.keyboard.press('ControlOrMeta+v');
    const verify = () => page.waitForFunction((html) =>
      document.querySelector('.ProseMirror')?.editor.getHTML() === html, expected, {timeout: 5000});
    await verify();
    await newDocument();
    assert.equal(await dropFiles(editor.locator('p').first(), [{name: 'paragraphs.md', source}]), true);
    await verify();
  }

  for (const [fragment, expected] of [
    ['[docs][guide]\n\n[guide]: /guide', '<a'],
    ['word&#9;word&#32;\n', '<p>word\tword </p>'],
    ['word&#160;word', '<p>word&nbsp;word</p>'],
    ['First line  \nsecond line', 'First line<br>second line'],
    ['Math $x^2$', 'data-latex="x^2"'],
    ['First line\nsecond line', '<p>First line</p><p>second line</p>'],
    ['<strong>literal tag</strong>', '&lt;strong&gt;literal tag&lt;/strong&gt;'],
  ]) {
    await newDocument();
    await copyMarkdown(page, fragment);
    await editor.focus();
    await page.keyboard.press('ControlOrMeta+v');
    await page.waitForFunction((html) => document.querySelector('.ProseMirror')?.editor.getHTML().includes(html), expected, {timeout: 5000});
  }
}

export async function smokeMarkdown(browser, url, artifactDir) {
  const page = await browser.newPage();
  try {
    const fixture = new URL('markdown-editor.html', url);
    await page.goto(fixture.href + '?initial');
    const editor = page.locator('.ProseMirror');
    await editor.getByRole('heading', {name: 'Initial Markdown'}).waitFor();

    await page.goto(fixture.href);
    const existing = editor.getByText('Existing content', {exact: true});
    await existing.waitFor();
    await checkLongMarkdown(editor);
    await checkMarkdownRegressions(editor);
    await editor.press('End');
    assert.equal(await dropFiles(existing, [{name: 'inline.MD', source: '**inserted** '}], 9), true);
    await editor.locator('strong').getByText('inserted').waitFor();
    assert.match(await editor.textContent(), /^Existing inserted content$/);
    await page.getByLabel('Markdown source').fill(source);
    await page.getByRole('button', {name: 'Load Markdown string'}).click();
    await editor.getByRole('heading', {name: 'Markdown document'}).waitFor();
    assert.equal(await editor.locator('p br:not(.ProseMirror-trailingBreak)').count(), 1);
    assert.equal(await editor.getByRole('link', {name: 'docs'}).getAttribute('href'), '/guide');

    await page.getByRole('button', {name: 'New blank document'}).click();
    await editor.getByRole('heading').waitFor({state: 'detached'});
    const blank = editor.locator('p').first();
    assert.equal(await dropFiles(blank, [{name: 'notes.MD', source: '\uFEFF' + source}]), true);
    await editor.getByRole('heading', {name: 'Markdown document'}).waitFor();
    assert.equal(await editor.getByRole('link', {name: 'docs'}).getAttribute('href'), '/guide');
    assert.match(await page.getByTestId('markdown-html').textContent(), /First line<br>second line/);

    const saved = await snapshot(editor);
    await dropFiles(blank, [{name: 'valid.html', source: '<p>Do not add</p>'}, {name: 'broken.md', source: [0xff]}]);
    await page.getByRole('alert').getByText('Could not insert the dropped file.').waitFor();
    assert.deepEqual(await snapshot(editor), saved);
    await dropFiles(blank, [
      {name: 'notes.HTML', source: '<h2>From HTML</h2>'},
      {name: 'notes.json', source: JSON.stringify({type: 'doc', content: [{type: 'paragraph', content: [{type: 'text', text: 'From JSON'}]}]})},
    ]);
    await editor.getByRole('heading', {name: 'From HTML'}).waitFor();
    await editor.getByText('From JSON').waitFor();
    await editor.getByRole('heading', {name: 'Markdown document'}).waitFor();

    await page.getByLabel('Markdown source').fill(formulas);
    await page.getByRole('button', {name: 'Load Markdown string'}).click();
    await editor.getByRole('heading', {name: 'Body math'}).waitFor();
    const inlineMath = editor.locator('[data-type="inline-math"]');
    const blockMath = editor.locator('[data-type="block-math"]');
    assert.deepEqual(await inlineMath.evaluateAll((nodes) => nodes.map((node) => node.dataset.latex)), ['x^2', 'y+1']);
    assert.deepEqual(await blockMath.evaluateAll((nodes) => nodes.map((node) => node.dataset.latex)), ['\\frac{a}{b}', 'z^2']);
    assert.equal(await editor.locator('.tiptap-mathematics-render .katex math').count(), 4);
    assert.match(await editor.textContent(), /\$MFT and \$FILE_NAME\. Price: \$10 or \$20/);
    assert.equal(await editor.locator('p code').textContent(), '$inline$');
    assert.equal(await editor.locator('pre code').textContent(), '$$ $& ~literal~');

    await page.setViewportSize({width: 320, height: 800});
    await inlineMath.first().click();
    const editorDialog = page.getByRole('dialog', {name: 'Edit formula'});
    await editorDialog.waitFor({timeout: 3000});
    const dialogBox = await editorDialog.boundingBox();
    assert.ok(dialogBox && dialogBox.x >= 0 && dialogBox.x + dialogBox.width <= 320);
    const input = editorDialog.getByRole('textbox', {name: 'LaTeX formula'});
    const preview = editorDialog.getByRole('group', {name: 'Preview'});
    const apply = editorDialog.getByRole('button', {name: 'Apply'});
    assert.equal(await input.inputValue(), 'x^2');
    await preview.locator('math msup').getByText('2', {exact: true}).waitFor();
    await input.fill('\\frac{');
    await preview.getByRole('status').getByText('Check the LaTeX syntax.').waitFor();
    assert.ok(await apply.isDisabled());
    await input.fill('x^3');
    await preview.locator('math msup').getByText('3', {exact: true}).waitFor();
    assert.equal(await inlineMath.first().getAttribute('data-latex'), 'x^2');
    await apply.click();
    await inlineMath.locator('math msup').getByText('3', {exact: true}).waitFor();
    assert.match(await page.getByTestId('markdown-html').textContent(), /data-latex="x\^3"/);
    assert.match(await page.getByTestId('markdown-json').textContent(), /"latex":"x\^3"/);

    await blockMath.first().click();
    await preview.locator('math mfrac').waitFor();
    if (artifactDir) await page.screenshot({path: `${artifactDir}/formula-dialog-320.png`});
    await page.keyboard.press('Escape');
    await editorDialog.waitFor({state: 'hidden'});
    await page.waitForFunction(() => document.activeElement?.classList.contains('ProseMirror'));
    await page.keyboard.press('Enter');
    await editorDialog.waitFor();
    await page.keyboard.press('Escape');
    await editorDialog.waitFor({state: 'hidden'});

    await page.getByRole('button', {name: 'New blank document'}).click();
    await editor.getByRole('heading').first().waitFor({state: 'detached'});
    await editor.focus();
    const formulaButton = page.getByRole('group', {name: 'Text formatting'}).getByRole('button', {name: 'Insert formula', exact: true});
    assert.equal(await formulaButton.evaluate((button) => button.previousElementSibling?.getAttribute('aria-label')), 'Link');
    await formulaButton.click();
    const newFormula = page.getByRole('dialog', {name: 'Insert formula'});
    assert.equal(await page.getByRole('menu').count(), 0);
    await newFormula.getByRole('textbox', {name: 'LaTeX formula'}).fill('\\sum_{i=1}^{n} i');
    await newFormula.locator('.tiptap-editor-math-preview math').waitFor();
    await newFormula.getByRole('button', {name: 'Apply'}).click();
    await blockMath.locator('math').waitFor();
    await checkPasteAndReopen(page, editor, fixture);
  } finally {
    await page.close();
  }
}
