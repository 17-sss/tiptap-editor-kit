import assert from 'node:assert/strict';
import * as regressions from './document-regressions.mjs';
import * as htmlExport from './html-export-smoke.mjs';
import {readFile} from 'node:fs/promises';

const content = '# Local document\n\nA **saved** equation: $x^2$.\n\n$$\n\\frac{a}{b}\n$$';
const markdownFile = {name: 'notes.md', mimeType: 'text/markdown', buffer: Buffer.from(content)};

function documentUI(page) {
  const toolbar = page.getByRole('toolbar', {name: 'Text editing tools'});
  const bar = toolbar.getByRole('group', {name: 'Document', exact: true});
  const saveAs = bar.getByRole('button', {name: 'Save as', exact: true});
  return {
    toolbar,
    bar,
    editor: page.locator('.ProseMirror'),
    dirty: bar.getByRole('img', {name: 'Unsaved changes'}),
    open: bar.getByRole('button', {name: 'Open', exact: true}),
    save: bar.getByRole('button', {name: 'Save', exact: true}),
    saveAsButton: saveAs,
    saveAs: () => saveAs.click(),
  };
}

async function loadFile(page, ui, file) {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), ui.open.click()]);
  await chooser.setFiles(file);
}

async function previewAndResume(page, ui) {
  const toggle = page.getByRole('button', {name: 'Toggle view only'});
  await toggle.click();
  await ui.toolbar.waitFor({state: 'detached'});
  await toggle.click();
  await ui.bar.waitFor();
}

async function download(page, action) {
  const [file] = await Promise.all([page.waitForEvent('download'), action()]);
  return {name: file.suggestedFilename(), buffer: await readFile(await file.path())};
}

async function pasteMarkdown(page, editor, markdown) {
  const field = page.getByRole('textbox', {name: 'Markdown source'});
  await field.fill(markdown);
  await field.press('ControlOrMeta+a');
  await field.press('ControlOrMeta+c');
  assert.equal((await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n'), markdown.replace(/\r\n/g, '\n'));
  await page.getByRole('button', {name: 'New blank document'}).click();
  await editor.focus();
  await page.keyboard.press('ControlOrMeta+v');
}

async function saveAsFile(page, ui, name, format) {
  await ui.saveAs();
  const dialog = page.getByRole('dialog', {name: 'Save as'});
  await dialog.getByLabel('File name').fill(name);
  await dialog.getByLabel('Format').selectOption(format);
  return download(page, () => dialog.getByRole('button', {name: 'Download', exact: true}).click());
}

async function verifyDocument(editor) {
  await editor.getByRole('heading', {name: 'Local document'}).waitFor();
  assert.equal(await editor.locator('strong').textContent(), 'saved');
  assert.equal(await editor.locator('.katex math').count(), 2);
}

async function exerciseMarkdownRoundTrip(page, fixture) {
  const url = fixture + '?files';
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], {origin: new URL(url).origin});
  const image = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';
  const callout = ':::callout\nPlain callout text\n:::';
  const markdown = [
    '# Markdown parity',
    `Before ![Inline sample](${image} "Inline title") after.`,
    `![Block sample](${image})`,
    `Before [https://example.org ![Linked sample \\]](${image} "Image title")](</target path> "Link \\"title\\"") after.`,
    `[![Linked only](${image})](/standalone)`,
    `[Photo: ![Linked with label](${image}) continued](/mixed)`,
    `| Linked image | Literal pipe |\n| --- | --- |\n| [![Table sample](${image})](/table) | A \\| B |`,
    '[Draft]',
    '> [!NOTE]\n> Keep the brackets.',
    '\\# Not a heading',
    '3\\. Not a list',
    '\\-\\-\\-',
    'One line\n\\=\\=\\=',
    'Literal \\=\\=\\=not highlighted\\=\\=\\= next to ==real highlight==.',
    'Literal money \\$x\\$ next to real math $y^2$ and `code $z$ [x]`.',
    '\\$\\$not math\\$\\$',
    '\\$$also not math$$',
    'Keep www\\.example.com as text.',
    '\\:::callout\nNot a callout\n\\:::',
    '\\[z^2\\]',
    callout,
    '```text\n\\[literal\\]\n```',
    'End of document.',
  ].join('\n\n');

  const ui = documentUI(page);
  const sourceFile = (name, buffer) => ({name, mimeType: 'text/markdown', buffer});
  const snapshot = () => ui.editor.evaluate(({editor}) => ({html: editor.getHTML(), json: editor.getJSON()}));
  const inlineImage = ui.editor.locator('p > img[alt="Inline sample"]');
  const calloutNode = ui.editor.locator('[data-tiptap-custom-node="callout"]');

  async function paste(source) {
    await pasteMarkdown(page, ui.editor, source);
  }

  async function verifyMarkdown() {
    await ui.editor.getByRole('heading', {name: 'Markdown parity'}).waitFor();
    await inlineImage.waitFor();
    assert.equal(await inlineImage.getAttribute('title'), 'Inline title');
    assert.equal(await inlineImage.locator('..').textContent(), 'Before  after.');
    assert.equal(await ui.editor.locator('[data-node="image"] img[alt="Block sample"]').count(), 1);
    const linkedImage = ui.editor.locator('p > a[href="/target path"] > img');
    assert.equal(await linkedImage.getAttribute('title'), 'Image title');
    assert.equal(await linkedImage.getAttribute('alt'), 'Linked sample ]');
    assert.equal(await linkedImage.locator('..').getAttribute('title'), 'Link "title"');
    assert.equal(await linkedImage.locator('..').textContent(), 'https://example.org ');
    assert.equal(await ui.editor.locator('p > a[href="/standalone"] > img[alt="Linked only"]').count(), 1);
    assert.equal(await ui.editor.locator('a[href="/mixed"]').textContent(), 'Photo:  continued');
    assert.equal(await ui.editor.locator('td a[href="/table"] > img[alt="Table sample"]').count(), 1);
    await ui.editor.getByText('A | B', {exact: true}).waitFor();
    await ui.editor.getByText('[Draft]', {exact: true}).waitFor();
    assert.match(await ui.editor.locator('blockquote').textContent(), /^\[!NOTE\]/);
    for (const literal of ['# Not a heading', '3. Not a list', '---', '$$not math$$', '$$also not math$$', 'Keep www.example.com as text.']) {
      await ui.editor.locator('p').getByText(literal, {exact: true}).waitFor();
    }
    assert.equal(await ui.editor.locator('hr, ol, a[href*="www.example.com"]').count(), 0);
    assert.equal(await ui.editor.locator('mark').textContent(), 'real highlight');
    assert.equal(await ui.editor.locator('p').filter({hasText: 'Not a callout'}).locator('br').count(), 0);
    assert.equal(await ui.editor.locator('[data-type="block-math"]').count(), 1);
    assert.equal(await ui.editor.locator('[data-type="block-math"]').getAttribute('data-latex'), 'z^2');
    assert.equal(await ui.editor.locator('[data-type="inline-math"]').count(), 1);
    assert.equal(await ui.editor.locator('[data-type="inline-math"]').getAttribute('data-latex'), 'y^2');
    assert.equal(await ui.editor.locator('p code').textContent(), 'code $z$ [x]');
    assert.equal(await ui.editor.locator('pre code').textContent(), '\\[literal\\]');
    assert.equal(await calloutNode.textContent(), 'Plain callout text');
  }

  async function saveAndReopen(name, expected) {
    const saved = await saveAsFile(page, ui, name, 'markdown');
    assert.equal(saved.name, `${name}.md`);
    await page.reload();
    await loadFile(page, ui, sourceFile(saved.name, saved.buffer));
    await verifyMarkdown();
    assert.deepEqual(await snapshot(), expected, `${name}.md changed on reopening`);
    return saved.buffer;
  }

  await page.goto(url);
  await paste(callout);
  await calloutNode.getByText('Plain callout text', {exact: true}).waitFor();

  await page.reload();
  await loadFile(page, ui, sourceFile('source.md', Buffer.from(markdown)));
  await verifyMarkdown();
  const expected = await snapshot();
  const savedFromFile = await saveAndReopen('from-file', expected);
  assert.deepEqual(await saveAndReopen('from-reopened-file', expected), savedFromFile);

  await page.reload();
  await paste(markdown);
  await verifyMarkdown();
  assert.deepEqual(await snapshot(), expected, 'file and native paste produced different documents');
  const savedFromClipboard = await saveAndReopen('from-clipboard', expected);
  assert.deepEqual(savedFromClipboard, savedFromFile);
}

async function exerciseNestedTasks(page, fixture) {
  const url = fixture + '?files';
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], {origin: new URL(url).origin});
  await page.goto(url);
  const ui = documentUI(page);
  const snapshot = () => ui.editor.evaluate(({editor}) => editor.getJSON());
  await ui.editor.evaluate(({editor}) => editor.commands.setContent(
    '<p>Start</p><p></p>' +
    '<ul data-type="taskList"><li data-type="taskItem" data-checked="true"><p>First</p>' +
    '<ol start="20"><li><p>Twenty</p></li><li><p>Twenty-one</p></li></ol>' +
    '<pre><code class="language-js">\tlet value = 1\n\t\tvalue++</code></pre></li>' +
    '<li data-type="taskItem"><p>Second</p><ul><li><p></p></li><li><p>List</p></li></ul></li>' +
    '<li data-type="taskItem"><p>Third</p>' +
    '<ul data-type="taskList"><li data-type="taskItem"><p>Child A</p></li></ul>' +
    '<ul data-type="taskList"><li data-type="taskItem"><p>Child B</p></li></ul></li></ul>' +
    '<p></p><ol><li><p>Parent</p><ul data-type="taskList"><li data-type="taskItem">' +
    '<p style="text-align:right"><strong>Nested</strong></p><p>Another paragraph</p></li></ul></li></ol>' +
    '<p>End</p>',
  ));
  const original = await snapshot();
  const file = await saveAsFile(page, ui, 'nested', 'markdown');
  const source = file.buffer.toString();
  assert.match(source, /^Start\n{4}- \[x\] First/);
  await page.reload();
  await loadFile(page, ui, {...file, mimeType: 'text/markdown'});
  await ui.bar.getByText(file.name, {exact: true}).waitFor();
  assert.deepEqual(await snapshot(), original);
  await pasteMarkdown(page, ui.editor, source);
  await ui.editor.getByText('End', {exact: true}).waitFor();
  assert.deepEqual(await snapshot(), original);
}

async function exerciseExtendedFormatting(page, fixture) {
  const ui = documentUI(page);
  const url = fixture + '?files';
  const snapshot = () => ui.editor.evaluate(({editor}) => editor.getJSON());
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], {origin: new URL(url).origin});
  await page.route('**/fixtures/image.png', (route) => route.fulfill({
    contentType: 'image/png',
    body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a+XkAAAAASUVORK5CYII=', 'base64'),
  }));
  async function open(name, buffer) {
    await page.goto(url);
    await loadFile(page, ui, {name, mimeType: 'application/octet-stream', buffer});
    await ui.bar.getByText(name, {exact: true}).waitFor();
  }

  const source = [
    '##### 제목 5',
    '###### 제목 6',
    '**일반 단어**를 *기울임*과 ~~취소선~~으로 표시합니다.',
    '**바깥 *중첩* 강조**와 <u><code>sample()</code></u>',
    '**일반 [링크](/guide) 설명**과 ~~`old()`~~',
    '<strong>C++</strong>의 <strong>(설정)</strong>을 열고 <s>getValue()</s>를 호출합니다.',
    '<s><code>x `y` ~~</code></s>',
    ':::callout\n\nx<sup>2</sup> + H<sub>2</sub>O, <mark>option=value</mark>\n\n:::',
    '1. **시작**\n2. 목록\n   - [x] 선택\n   - [ ] 미선택',
    '글 <img width="65" src="/fixtures/image.png" alt="예시"> 끝',
    '마지막 문단',
  ].join('\n\n');

  async function checkSource(lastLine) {
    const {content} = await snapshot();
    const runs = (block) => block.content.map((node) => [node.text, ...(node.marks ?? []).map(({type}) => type)]);
    assert.equal(content.length, 11);
    assert.deepEqual(content.slice(0, 2).map((n) => [n.type, n.attrs.level, n.content[0].text]),
      [['heading', 5, '제목 5'], ['heading', 6, '제목 6']]);
    assert.deepEqual(runs(content[2]), [['일반 단어', 'bold'], ['를 '], ['기울임', 'italic'], ['과 '], ['취소선', 'strike'], ['으로 표시합니다.']]);
    assert.deepEqual(runs(content[3]), [['바깥 ', 'bold'], ['중첩', 'bold', 'italic'], [' 강조', 'bold'], ['와 '], ['sample()', 'code', 'underline']]);
    assert.deepEqual(runs(content[4]), [['일반 ', 'bold'], ['링크', 'link', 'bold'], [' 설명', 'bold'], ['과 '], ['old()', 'code', 'strike']]);
    assert.equal(content[4].content[1].marks[0].attrs.href, '/guide');
    assert.deepEqual(runs(content[5]), [['C++', 'bold'], ['의 '], ['(설정)', 'bold'], ['을 열고 '], ['getValue()', 'strike'], ['를 호출합니다.']]);
    assert.deepEqual(runs(content[6]), [['x `y` ~~', 'code', 'strike']]);
    assert.equal(content[7].type, 'callout');
    assert.deepEqual(runs(content[7].content[0]), [['x'], ['2', 'superscript'], [' + H'], ['2', 'subscript'], ['O, '], ['option=value', 'highlight']]);
    assert.equal(content[8].type, 'orderedList');
    assert.deepEqual(runs(content[8].content[0].content[0]), [['시작', 'bold']]);
    const [label, tasks] = content[8].content[1].content;
    assert.deepEqual(runs(label), [['목록']]);
    assert.equal(tasks.type, 'taskList');
    assert.deepEqual(tasks.content.map((n) => [n.attrs.checked, n.content[0].content[0].text]), [[true, '선택'], [false, '미선택']]);
    const [left, image, right] = content[9].content;
    assert.deepEqual([left.text, image.type, image.attrs.src, image.attrs.width, image.attrs.alt, right.text],
      ['글 ', 'inlineImage', '/fixtures/image.png', 65, '예시', ' 끝']);
    assert.equal(await ui.editor.locator('img[alt="예시"]').evaluate((el) => el.width), 65);
    assert.deepEqual(runs(content[10]), [[lastLine]]);
  }

  await open('extended.md', Buffer.from(source));
  await checkSource('마지막 문단');
  const original = await snapshot();
  await ui.editor.locator('p').last().click();
  await page.keyboard.press('End');
  await page.keyboard.insertText(' 수정');
  const expected = await snapshot();
  await checkSource('마지막 문단 수정');
  const toggle = page.getByRole('button', {name: 'Toggle view only'});
  await toggle.click();
  await checkSource('마지막 문단 수정');
  assert.deepEqual(await snapshot(), expected);
  await toggle.click();
  const markdown = await saveAsFile(page, ui, 'extended', 'markdown');
  const json = await saveAsFile(page, ui, 'extended', 'json');
  await open(json.name, json.buffer);
  assert.deepEqual(await snapshot(), expected);
  await pasteMarkdown(page, ui.editor, source);
  await ui.editor.locator('h6').waitFor();
  assert.deepEqual(await snapshot(), original);
  await open(markdown.name, markdown.buffer);
  await checkSource('마지막 문단 수정');
  assert.deepEqual(await snapshot(), expected);
  for (const text of ['**일반 단어**를 *기울임*과 ~~취소선~~으로', '**바깥 *중첩* 강조**와', '**일반 [링크](/guide) 설명**과 ~~`old()`~~']) {
    assert.ok(markdown.buffer.toString().includes(text), text);
  }
  await pasteMarkdown(page, ui.editor, markdown.buffer.toString());
  await ui.editor.locator('h6').waitFor();
  assert.deepEqual(await snapshot(), expected);

  // Produce punctuation and whitespace boundaries through the actual formatting button.
  for (const [prefix, text, suffix] of [['', 'C++', '의'], ['', '(설정)', '을'], ['앞', ' 본문 ', '뒤']]) {
    await page.getByRole('button', {name: 'New blank document'}).click();
    await ui.editor.fill(prefix + text);
    await ui.editor.evaluate((el, [from, to]) => el.editor.commands.setTextSelection({from, to}),
      [prefix.length + 1, prefix.length + text.length + 1]);
    await ui.toolbar.getByRole('button', {name: 'Bold', exact: true}).click();
    assert.equal(await ui.editor.locator('strong').textContent(), text);
    await page.keyboard.press('ArrowRight');
    await ui.toolbar.getByRole('button', {name: 'Bold', exact: true}).click();
    await page.keyboard.insertText(suffix);
    assert.equal(await ui.editor.textContent(), prefix + text + suffix);
    assert.equal(await ui.editor.locator('strong').textContent(), text);
    const styled = await snapshot();
    const saved = await saveAsFile(page, ui, 'styled', 'markdown');
    await open(saved.name, saved.buffer);
    assert.deepEqual(await snapshot(), styled, text);
  }

  await open('colors.md', Buffer.from('앞 **색상** 뒤'));
  const selectColor = () => ui.editor.evaluate(({editor}) => editor.commands.setTextSelection({from: 3, to: 5}));
  await selectColor();
  const picker = ui.toolbar.getByLabel('Text color', {exact: true});
  await picker.evaluate((input) => {
    input.value = '#1a2b3c';
    input.dispatchEvent(new Event('input', {bubbles: true}));
  });
  const colored = await snapshot();
  assert.equal(colored.content[0].content[1].marks.find((mark) => mark.type === 'textStyle').attrs.color, '#1a2b3c');
  for (const format of ['markdown', 'html', 'json']) {
    const saved = await saveAsFile(page, ui, 'colored', format);
    await open(saved.name, saved.buffer);
    await selectColor();
    await ui.toolbar.getByRole('button', {name: 'Clear text color'}).waitFor();
    assert.equal(await picker.inputValue(), '#1a2b3c', format + ' changed the text color picker');
    assert.deepEqual(await snapshot(), colored);
  }

  // Empty paragraphs made with Enter are distinct from a typed non-breaking space.
  await open('spaces.html', Buffer.from(
    '<p></p><p></p><p>Before</p><p>&nbsp;</p><p></p><p></p>' +
    '<ul><li><p>Item</p><p></p><p>Next</p></li></ul>' +
    '<callout><p>One</p><p></p><p>Two</p></callout><p>After</p>',
  ));
  await ui.editor.getByText('After', {exact: true}).click();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  const spaced = await snapshot();
  assert.equal(spaced.content[3].content[0].text, '\u00a0');
  assert.equal(spaced.content[6].content[0].content.length, 3);
  assert.equal(spaced.content[7].content.length, 3);
  assert.equal(spaced.content.length, 11);
  assert.ok(spaced.content.slice(-2).every((node) => node.type === 'paragraph' && !node.content));
  const spaces = await saveAsFile(page, ui, 'spaces', 'markdown');
  await open(spaces.name, spaces.buffer);
  assert.deepEqual(await snapshot(), spaced);
  await open('blank.html', Buffer.from('<p></p><p></p><p></p>'));
  const empty = await snapshot();
  assert.equal(empty.content.length, 3);
  const blank = await saveAsFile(page, ui, 'blank', 'markdown');
  await open(blank.name, blank.buffer);
  assert.deepEqual(await snapshot(), empty);
}

async function exerciseMixedDocumentRoundTrip(page, fixture) {
  const url = fixture + '?files';
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], {origin: new URL(url).origin});
  const image = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';
  const linkedImage = `<a href="/preview"><img src="${image}" alt="Preview"></a>`;
  const plainImage = `<img src="${image}" alt="Plain">`;
  const markdown = [
    'Read [`npm install`](/docs) and **use `code [x] $y$` literally**.',
    `Before ${linkedImage} and ${plainImage} after.`,
    `*Before [![Emphasis](${image})](/emphasis) after* and [$a^2$](/equation).`,
    '<br>Start  \nMiddle<br>',
    '| Break |\n| --- |\n| A<br>B |',
    'A multiline\n*title*\n===',
    '>\n\n-\n  List text',
    'A ` padded` and ` ` and $\\verb|\\)|$.',
    '~~~text\nKeep\n```\nliteral.\n~~~',
    ':::callout\nFirst\n:::\n:::callout\n```text\n:::\n```\n:::',
    '```mermaid\nflowchart LR\nA[Start] --> B[Finish]\n```',
    'After the diagram.',
  ].join('\n\n');
  const ui = documentUI(page);
  const snapshot = () => ui.editor.evaluate(({editor}) => ({html: editor.getHTML(), json: editor.getJSON()}));

  async function load(name, buffer) {
    await loadFile(page, ui, {name, mimeType: 'application/octet-stream', buffer});
    await ui.bar.getByText(name, {exact: true}).waitFor();
  }

  async function verify() {
    assert.equal(await ui.editor.locator('a[href="/docs"] code').textContent(), 'npm install');
    assert.equal(await ui.editor.locator('strong code').textContent(), 'code [x] $y$');
    assert.equal(await ui.editor.locator('p > a[href="/preview"] > img[alt="Preview"]').count(), 1);
    assert.equal(await ui.editor.locator('p > img[alt="Plain"]').count(), 1);
    assert.equal(await ui.editor.locator('p > em:has(+ a[href="/emphasis"])').textContent(), 'Before ');
    assert.equal(await ui.editor.locator('a[href="/equation"] [data-type="inline-math"]').getAttribute('data-latex'), 'a^2');
    assert.equal(await ui.editor.locator('p').filter({hasText: 'Start'}).locator('br:not(.ProseMirror-trailingBreak)').count(), 3);
    assert.equal(await ui.editor.locator('td br:not(.ProseMirror-trailingBreak)').count(), 1);
    assert.equal(await ui.editor.locator('h1').textContent(), 'A multiline\ntitle');
    assert.equal(await ui.editor.locator('li').textContent(), 'List text');
    const codes = await ui.editor.locator('p code').allTextContents();
    assert.ok(codes.includes(' padded') && codes.includes(' '));
    await ui.editor.locator('[data-type="inline-math"]').nth(1).locator('math').waitFor();
    assert.equal(await ui.editor.locator('pre code').filter({hasText: 'Keep'}).textContent(), 'Keep\n```\nliteral.');
    const callouts = ui.editor.locator('[data-tiptap-custom-node="callout"]');
    assert.equal(await callouts.first().textContent(), 'First');
    assert.equal(await callouts.nth(1).locator('pre code').textContent(), ':::');
    await ui.editor.locator('.tiptap-mermaid-preview svg').getByText('Finish', {exact: true}).waitFor();
  }

  await page.goto(url);
  await load('mixed.md', Buffer.from(markdown));
  await verify();
  const expected = await snapshot();
  for (const [format, extension] of [['markdown', '.md'], ['html', '.html'], ['json', '.json']]) {
    const saved = await saveAsFile(page, ui, `mixed-${format}`, format);
    assert.equal(saved.name, `mixed-${format}${extension}`);
    await page.reload();
    await load(saved.name, saved.buffer);
    await verify();
    assert.deepEqual(await snapshot(), expected, `${format} changed the mixed document`);
  }

  await page.reload();
  const field = page.getByRole('textbox', {name: 'Markdown source'});
  await field.fill(markdown);
  await page.getByRole('button', {name: 'Load Markdown string'}).click();
  await verify();
  assert.deepEqual(await snapshot(), expected, 'the Markdown string changed the mixed document');

  await pasteMarkdown(page, ui.editor, markdown);
  await verify();
  assert.deepEqual(await snapshot(), expected, 'native paste changed the mixed document');

  await page.reload();
  const standaloneInlineImage = `<img src="${image}" alt="A &quot;quote&quot;" title="x &lt; y">`;
  await load('external.html', Buffer.from(
    `<p>Before ${linkedImage} and ${plainImage} after.</p>${linkedImage}<p>${standaloneInlineImage}</p><p>End.</p>`,
  ));
  assert.equal(await ui.editor.locator('p > a[href="/preview"] > img[alt="Preview"]').count(), 2);
  assert.equal(await ui.editor.locator('p > img[alt="Plain"]').count(), 1);
  assert.equal(await ui.editor.locator('p > img[title="x < y"]').getAttribute('alt'), 'A "quote"');
  assert.equal(await ui.editor.locator('p').first().textContent(), 'Before  and  after.');
  const expectedHtml = await snapshot();
  const converted = await saveAsFile(page, ui, 'from-html', 'markdown');
  await page.reload();
  await load(converted.name, converted.buffer);
  assert.deepEqual(await snapshot(), expectedHtml, 'HTML to Markdown changed the image positions or attributes');
}

async function assertDocumentControlsFit(ui) {
  const toolbarBounds = await ui.toolbar.boundingBox();
  assert.ok(toolbarBounds);
  for (const control of [ui.open, ui.save, ui.saveAsButton]) {
    await control.scrollIntoViewIfNeeded();
    const bounds = await control.boundingBox();
    assert.ok(bounds && bounds.x >= toolbarBounds.x && bounds.x + bounds.width <= toolbarBounds.x + toolbarBounds.width);
  }
}

async function exerciseStructuredTables(page, fixture) {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], {origin: new URL(fixture).origin});
  await page.goto(fixture + '?files');
  const ui = documentUI(page);
  const html = [
    '<p style="text-align: center">가운데 <strong>정렬</strong> <span data-type="inline-math" data-latex="x+y"></span></p>',
    '<table style="text-align: right"><tbody>',
    '<tr><td colspan="2" colwidth="120,160">병합</td></tr>',
    '<tr><td colwidth="120"><p>첫째</p><p>둘째</p></td>',
    '<td colwidth="160"><ul><li>사과</li><li>배</li></ul></td></tr>',
    '</tbody></table>',
    '<table><tr><th style="text-align:right">Plain</th></tr><tr><td style="text-align:right">Cell</td></tr></table>',
    '<table><tr><th>Second</th></tr><tr><td>Value</td></tr></table>',
    '<table><tr><th style="text-align:left">Left</th><th>Default</th></tr>' +
    '<tr><td style="text-align:right">Right</td><td style="text-align:center">Center</td></tr></table>',
    '<p>마지막 문단</p>',
  ].join('');
  const snapshot = () => ui.editor.evaluate(({editor}) => editor.getJSON());
  await loadFile(page, ui, {name: 'table.html', mimeType: 'text/html', buffer: Buffer.from(html)});
  await ui.editor.getByText('Cell', {exact: true}).click();
  await page.keyboard.press('End');
  await page.keyboard.insertText('   a\tb ');
  await ui.editor.getByText('둘째').click();
  await page.keyboard.press('Home');
  await page.keyboard.insertText('  ');
  await ui.editor.getByText('마지막 문단').click();
  await page.keyboard.press('End');
  await page.keyboard.insertText(' 수정');
  const original = await snapshot();
  assert.equal(original.content[0].attrs.textAlign, 'center');
  assert.equal(original.content[0].content.at(-1).attrs.latex, 'x+y');
  const table = original.content[1];
  assert.equal(table.attrs.textAlign, 'right');
  assert.equal(table.content.length, 2);
  const cell = table.content[0].content[0];
  assert.equal(cell.attrs.colspan, 2);
  assert.deepEqual(cell.attrs.colwidth, [120, 160]);
  assert.equal(table.content[1].content[0].content.length, 2);
  assert.equal(table.content[1].content[0].content[1].content[0].text, '  둘째');
  assert.equal(table.content[1].content[1].content[0].type, 'bulletList');
  const alignment = table => table.content.map(row => row.content.map(cell => cell.attrs.align));
  assert.deepEqual(alignment(original.content[2]), [['right'], ['right']]);
  assert.equal(original.content[2].content[1].content[0].content[0].content[0].text, 'Cell   a\tb ');
  assert.deepEqual(alignment(original.content[4]), [['left', null], ['right', 'center']]);
  await previewAndResume(page, ui);
  for (const format of ['markdown', 'json', 'html']) {
    const saved = await saveAsFile(page, ui, 'table', format);
    await page.reload();
    await loadFile(page, ui, {...saved, mimeType: 'application/octet-stream'});
    await ui.editor.getByText('마지막 문단 수정').waitFor();
    assert.deepEqual(await snapshot(), original, format);
    if (format === 'markdown') {
      const source = saved.buffer.toString();
      assert.match(source, /\| Plain\s*\|\n\| -+: \|/);
      assert.match(source, /\| Second\s*\|/);
      await pasteMarkdown(page, ui.editor, source);
      await ui.editor.getByText('마지막 문단 수정').waitFor();
      assert.deepEqual(await snapshot(), original, 'paste');
    }
  }
}

async function exerciseHeadingLinks(page, fixture) {
  await page.goto(fixture + '?files');
  const ui = documentUI(page);
  const id = '문서.항목-2';
  const html = `<p><a href="#${encodeURIComponent(id)}"><strong>항목으로 이동</strong></a></p>` +
    '<p>본문</p>'.repeat(35) + `<h2 id="${id}">두 번째 항목</h2><p>끝</p>`;
  const heading = ui.editor.locator('h2');
  const inView = () => heading.evaluate((element) => new Promise((resolve) => {
    const observer = new IntersectionObserver(([entry]) => {
      observer.disconnect();
      resolve(entry.isIntersecting);
    });
    observer.observe(element);
  }));
  const toggle = page.getByRole('button', {name: 'Toggle view only'});
  await loadFile(page, ui, {name: 'anchors.html', mimeType: 'text/html', buffer: Buffer.from(html)});
  assert.equal(await heading.getAttribute('id'), id);
  await heading.click();
  await page.keyboard.press('End');
  await page.keyboard.insertText(' 수정');
  for (const format of ['markdown', 'json', 'html']) {
    const saved = await saveAsFile(page, ui, 'anchors', format);
    if (format === 'html') assert.doesNotMatch(saved.buffer.toString(), /<a [^>]*target="_blank"/);
    await page.reload();
    await loadFile(page, ui, {...saved, mimeType: 'application/octet-stream'});
    await heading.filter({hasText: '두 번째 항목 수정'}).waitFor();
    assert.equal(await heading.getAttribute('id'), id);
    await page.evaluate((id) => {
      const other = document.createElement('h2');
      other.id = id;
      other.textContent = 'Other document';
      document.body.prepend(other);
    }, id);
    await toggle.click();
    const link = ui.editor.getByRole('link', {name: '항목으로 이동'});
    await link.scrollIntoViewIfNeeded();
    assert.equal(await inView(), false);
    if (format === 'json') await link.press('Enter');
    else await link.locator('strong').click();
    assert.equal(await inView(), true);
    assert.equal(page.context().pages().length, 1);
    assert.equal(page.url(), fixture + '?files');
    await toggle.click();
  }
}

async function exerciseOverlappingLinks(page, fixture) {
  const ui = documentUI(page);
  const url = fixture + '?files';
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], {origin: new URL(url).origin});
  const snapshot = () => ui.editor.evaluate(({editor}) => ({html: editor.getHTML(), json: editor.getJSON()}));

  async function open(name, buffer) {
    await loadFile(page, ui, {name, mimeType: 'application/octet-stream', buffer});
    await ui.bar.getByText(name, {exact: true}).waitFor();
  }

  const html = [
    '<p><code><a href="/one">One</a> <a href="/two" title="B &amp; C">Two</a></code></p>',
    '<table><tbody><tr><th>Example</th></tr><tr><td>',
    '<code><a href="/pipe">A | B</a><strong> &lt;tag&gt; </strong></code>',
    '</td></tr></tbody></table>',
  ].join('');
  const math = [
    'A [$x\\]$](/math-close) and [$\\left[1\\right]$](/math-balanced).',
    '| Linked equation |\n| --- |\n| [$\\text{a\\|b}$](/math-table) |',
  ].join('\n\n');
  const cases = [
    ['overlap.html', html, '/one', '/two', '/pipe'],
    ['formulas.md', math, '/math-close', '/math-balanced', '/math-table'],
  ];
  for (const [name, source, ...links] of cases) {
    await page.goto(url);
    await open(name, Buffer.from(source));
    for (const href of links) {
      const linkedContent = ui.editor.locator(`a[href="${href}"] :is(code, [data-type="inline-math"])`);
      assert.equal(await linkedContent.count(), 1);
    }
    const expected = await snapshot();
    const saved = await saveAsFile(page, ui, 'saved-' + name, 'markdown');
    await page.reload();
    await open(saved.name, saved.buffer);
    assert.deepEqual(await snapshot(), expected, name + ' changed after Markdown save and reopen');
    assert.deepEqual((await saveAsFile(page, ui, 'resaved', 'markdown')).buffer, saved.buffer);

    // Start the clipboard round trip independently of the save dialog restoring focus.
    await page.reload();
    await pasteMarkdown(page, ui.editor, saved.buffer.toString());
    assert.deepEqual(await snapshot(), expected, name + ' changed when pasting the saved Markdown');
  }
}

async function exerciseOfflineFiles(page, fixture) {
  await page.goto(fixture + '?files');
  const ui = documentUI(page);
  await ui.editor.getByText('Existing content').waitFor();
  const requests = [];
  page.on('request', (request) => {
    if (/^https?:/.test(request.url())) requests.push(request.resourceType());
  });
  page.on('websocket', () => requests.push('websocket'));
  await page.context().setOffline(true);

  const pixel = 'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  const image = ui.editor.locator('img[alt="local.gif"]');
  await ui.editor.press('End');
  await page.locator('.tiptap-editor-file-input').setInputFiles({
    name: 'local.gif', mimeType: 'image/gif', buffer: Buffer.from(pixel, 'base64'),
  });
  await ui.dirty.waitFor();
  assert.equal(await image.getAttribute('src'), 'data:image/gif;base64,' + pixel);
  for (const format of ['markdown', 'json', 'html']) {
    const saved = await saveAsFile(page, ui, 'local', format);
    assert.ok(saved.buffer.includes(pixel), format);
    await page.getByText('New blank document').click();
    await image.waitFor({state: 'detached'});
    await loadFile(page, ui, {...saved, mimeType: 'application/octet-stream'});
    await ui.editor.getByText('Existing content').waitFor();
    assert.equal(await image.getAttribute('src'), 'data:image/gif;base64,' + pixel);
    await image.evaluate((el) => el.decode());
    await ui.dirty.waitFor({state: 'hidden'});
  }
  assert.deepEqual(requests, []);
}

async function exerciseDownloads(page, fixture, artifactDir) {
  await page.setViewportSize({width: 320, height: 800});
  await page.goto(fixture + '?files');
  const ui = documentUI(page);
  await ui.editor.getByText('Existing content').waitFor();
  await assertDocumentControlsFit(ui);
  await ui.editor.press('End');
  await page.keyboard.insertText(' Unsaved');
  await ui.dirty.waitFor();
  if (artifactDir) await ui.toolbar.screenshot({path: artifactDir + '/document-toolbar-320.png'});
  await ui.toolbar.getByRole('button', {name: 'Link', exact: true}).click();
  const linkInput = page.getByRole('textbox', {name: 'Link URL'});
  await linkInput.waitFor();
  await ui.bar.waitFor({state: 'attached'});
  await page.keyboard.press('Escape');
  await linkInput.waitFor({state: 'hidden'});
  await previewAndResume(page, ui);
  await ui.dirty.waitFor();

  await loadFile(page, ui, markdownFile);
  const confirmation = page.getByRole('dialog', {name: 'Open', exact: true});
  await confirmation.getByRole('button', {name: 'Cancel'}).click();
  await ui.editor.getByText('Existing content Unsaved').waitFor();
  await loadFile(page, ui, markdownFile);
  await confirmation.getByRole('button', {name: 'Discard and open'}).click();
  await verifyDocument(ui.editor);
  await ui.bar.getByText('notes.md', {exact: true}).waitFor();
  await ui.dirty.waitFor({state: 'hidden'});
  await ui.editor.press('ControlOrMeta+z');
  await verifyDocument(ui.editor);
  await loadFile(page, ui, {name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{')});
  await page.getByRole('alert').getByText('Could not open the file.').waitFor();
  await verifyDocument(ui.editor);

  await ui.editor.press('ControlOrMeta+s');
  const save = page.getByRole('dialog', {name: 'Save', exact: true});
  assert.equal(await save.getByLabel('File name').inputValue(), 'notes');
  const saved = await download(page, () => save.getByRole('button', {name: 'Download', exact: true}).click());
  assert.equal(saved.name, 'notes.md');
  assert.match(saved.buffer.toString(), /# Local document/);
  await page.getByRole('status').getByText('Download started.').waitFor();
  assert.ok(await ui.toolbar.locator('.tiptap-editor-toolbar').evaluate((el) => el.clientWidth >= 100));
  await ui.toolbar.getByRole('button', {name: 'Dismiss notification'}).click();
  await ui.toolbar.getByRole('status').waitFor({state: 'hidden'});

  const downloaded = [];
  for (const [format, extension] of [['json', '.json'], ['html', '.html'], ['markdown', '.md']]) {
    await ui.saveAs();
    const dialog = page.getByRole('dialog', {name: 'Save as'});
    const bounds = await dialog.boundingBox();
    assert.ok(bounds && bounds.x >= 0 && bounds.x + bounds.width <= 320);
    await dialog.getByLabel('File name').fill('copy-' + format);
    await dialog.getByLabel('Format').selectOption(format);
    const file = await download(page, () => dialog.getByRole('button', {name: 'Download', exact: true}).click());
    assert.equal(file.name, 'copy-' + format + extension);
    downloaded.push({...file, mimeType: 'application/octet-stream'});
  }
  const html = downloaded[1].buffer.toString();
  assert.match(html, /^<!doctype html>/);
  assert.match(html, /<mfrac>/);
  for (const file of downloaded) {
    await page.reload();
    await loadFile(page, ui, file);
    await verifyDocument(ui.editor);
  }
}

async function exerciseDesktopSave(page, fixture, artifactDir) {
  await page.goto(fixture + '?files');
  const ui = documentUI(page);
  await ui.saveAsButton.waitFor();
  const desktopControls = [
    ui.toolbar.getByRole('button', {name: 'Redo', exact: true}),
    ui.open,
    ui.save,
    ui.saveAsButton,
    ui.toolbar.getByRole('button', {name: 'Heading', exact: true}),
  ];
  const desktopBounds = await Promise.all(desktopControls.map((control) => control.boundingBox()));
  assert.ok(desktopBounds.every((bounds, index) => bounds && (!index || desktopBounds[index - 1].x < bounds.x)));
  if (artifactDir) await ui.toolbar.screenshot({path: artifactDir + '/document-toolbar-desktop.png'});
  const root = page.locator('.tiptap-editor-root');
  await root.evaluate((element) => { element.style.width = '280px'; });
  await assertDocumentControlsFit(ui);
  await root.evaluate((element) => element.style.removeProperty('width'));
  await ui.saveAsButton.waitFor();

  await ui.save.click();
  const dialog = page.getByRole('dialog', {name: 'Save', exact: true});
  await dialog.getByLabel('File name').fill('notes');
  await dialog.getByLabel('Format').selectOption('json');
  const first = await download(page, () => dialog.getByRole('button', {name: 'Download', exact: true}).click());
  assert.equal(first.name, 'notes.json');
  await dialog.waitFor({state: 'hidden'});
  await ui.editor.click();
  await page.keyboard.press('End');
  await page.keyboard.insertText(' Revised');
  await ui.dirty.waitFor();
  await ui.save.click();
  const second = await download(page, () => dialog.getByRole('button', {name: 'Download', exact: true}).click());
  assert.equal(second.name, first.name);
  assert.match(second.buffer.toString(), /Existing content Revised/);
  assert.doesNotMatch(first.buffer.toString(), /Revised/);
  await ui.dirty.waitFor({state: 'hidden'});
}

async function exerciseSaveDestination(page, fixture) {
  await page.addInitScript(() => {
    window.savePickers = [];
    window.fileWrites = [];
    window.showSaveFilePicker = async (options) => {
      window.savePickers.push(options);
      if (window.pickerError) throw new DOMException('Test picker', window.pickerError);
      const name = 'chosen-' + options.suggestedName;
      return {
        name,
        async createWritable() {
          let source;
          return {write: async (value) => { source = value; }, close: async () => window.fileWrites.push({name, source})};
        },
      };
    };
  });
  const downloads = [];
  page.on('download', (file) => downloads.push(file.suggestedFilename()));
  await page.goto(fixture + '?files');
  const ui = documentUI(page);
  await loadFile(page, ui, markdownFile);
  await verifyDocument(ui.editor);
  await ui.editor.press('End');
  await page.keyboard.insertText(' Revised');
  await ui.dirty.waitFor();

  const form = page.getByRole('dialog', {name: 'Save', exact: true});
  const choose = form.getByRole('button', {name: 'Choose save location'});
  await ui.save.click();
  await choose.waitFor();
  assert.deepEqual(await page.evaluate(() => window.savePickers), []);
  await page.evaluate(() => { window.pickerError = 'AbortError'; });
  await choose.click();
  await form.waitFor({state: 'hidden'});
  await ui.bar.and(page.locator('[aria-busy="false"]')).waitFor();
  await ui.dirty.waitFor();
  assert.deepEqual(await page.evaluate(() => window.fileWrites), []);

  await page.evaluate(() => { window.pickerError = undefined; });
  await ui.save.click();
  await choose.click();
  const status = page.getByRole('status').getByText('Saved', {exact: true});
  await status.waitFor();
  await previewAndResume(page, ui);
  await ui.bar.getByText('chosen-notes.md', {exact: true}).waitFor();
  await ui.save.click();
  await page.waitForFunction(() => window.fileWrites.length === 2);
  const written = await page.evaluate(() => ({pickers: window.savePickers, files: window.fileWrites}));
  assert.deepEqual(written.pickers.map(({suggestedName}) => suggestedName), ['notes.md', 'notes.md']);
  assert.deepEqual(written.files.map(({name}) => name), ['chosen-notes.md', 'chosen-notes.md']);
  assert.match(written.files[0].source, /Revised/);

  await page.evaluate(() => { window.pickerError = 'SecurityError'; });
  await ui.saveAs();
  const saveAs = page.getByRole('dialog', {name: 'Save as', exact: true});
  await saveAs.getByLabel('File name').fill('different');
  await saveAs.getByLabel('Format').selectOption('json');
  await saveAs.getByRole('button', {name: 'Choose save location'}).click();
  const downloadButton = saveAs.getByRole('button', {name: 'Download', exact: true});
  await downloadButton.waitFor();
  assert.deepEqual(downloads, []);
  assert.equal(await saveAs.getByLabel('File name').inputValue(), 'different');
  assert.equal((await download(page, () => downloadButton.click())).name, 'different.json');
  assert.deepEqual(await page.evaluate(() => window.savePickers.map(({suggestedName}) => suggestedName)), ['notes.md', 'notes.md', 'different.json']);
}

async function exerciseHostSaves(page, fixture) {
  const downloads = [];
  page.on('download', (file) => downloads.push(file.suggestedFilename()));
  await page.goto(fixture + '?host=defer');
  const ui = documentUI(page);
  await ui.editor.press('End');
  await page.keyboard.insertText(' Before save');
  await ui.dirty.waitFor();
  await ui.save.click();
  await page.waitForFunction(() => document.querySelector('[data-testid="document-host-save"]')?.textContent);
  const host = JSON.parse(await page.getByTestId('document-host-save').textContent());
  assert.equal(host.action, 'save');
  assert.equal(host.data.fileName, 'Hosted document.json');
  assert.match(host.data.html, /Before save/);
  assert.match(host.data.markdown, /Before save/);
  assert.equal(host.data.json.type, 'doc');
  await ui.editor.press('End');
  await page.keyboard.insertText(' After save');
  await page.evaluate(() => window.dispatchEvent(new Event('test-finish-save')));
  await ui.bar.and(page.locator('[aria-busy="false"]')).waitFor();
  await ui.dirty.waitFor();

  await page.goto(fixture + '?host=reject');
  await ui.editor.press('End');
  await page.keyboard.insertText(' Retained');
  await ui.saveAs();
  await page.getByRole('alert').getByText('Could not save the document.').waitFor();
  await ui.dirty.waitFor();
  assert.equal(JSON.parse(await page.getByTestId('document-host-save').textContent()).action, 'saveAs');
  assert.deepEqual(downloads, []);
}

async function exerciseExternalDocumentSaves(page, fixture) {
  const html = {name: 'external.html', mimeType: 'text/html', buffer: Buffer.from('<p>Imported external document</p>')};
  const ui = documentUI(page);
  const result = page.getByTestId('document-host-save');
  await page.goto(fixture + '?external&host');
  await ui.editor.getByText('External document', {exact: true}).waitFor();
  await loadFile(page, ui, html);
  await ui.bar.getByText(html.name, {exact: true}).waitFor();
  for (const [action, button] of [['save', ui.save], ['saveAs', ui.saveAsButton]]) {
    await button.click();
    await page.waitForFunction((expected) => {
      const payload = document.querySelector('[data-testid="document-host-save"]')?.textContent;
      return payload && JSON.parse(payload).action === expected;
    }, action);
    const {data} = JSON.parse(await result.textContent());
    assert.equal(data.format, 'html');
    assert.equal(data.markdown, null);
    assert.match(data.html, /Imported external document/);
    assert.equal(data.json.content[0].content[0].text, 'Imported external document');
    await ui.bar.and(page.locator('[aria-busy="false"]')).waitFor();
  }

  await page.goto(fixture + '?external');
  await ui.editor.getByText('External document', {exact: true}).waitFor();
  await loadFile(page, ui, html);
  await ui.bar.getByText(html.name, {exact: true}).waitFor();
  await ui.saveAs();
  const dialog = page.getByRole('dialog', {name: 'Save as'});
  const format = dialog.getByLabel('Format');
  assert.deepEqual(await format.locator('option').evaluateAll((options) => options.map((option) => option.value)), ['json', 'html']);
  assert.equal(await format.inputValue(), 'html');
  const saved = await download(page, () => dialog.getByRole('button', {name: 'Download', exact: true}).click());
  assert.equal(saved.name, html.name);
  assert.match(saved.buffer.toString(), /Imported external document/);
}

export async function smokeDocumentFiles(browser, url, artifactDir) {
  const fixture = new URL('markdown-editor.html', url).href;
  for (const test of [...Object.values(regressions), ...Object.values(htmlExport), exerciseOfflineFiles, exerciseDownloads, exerciseExtendedFormatting, exerciseNestedTasks, exerciseMarkdownRoundTrip, exerciseMixedDocumentRoundTrip, exerciseStructuredTables, exerciseHeadingLinks, exerciseOverlappingLinks, exerciseDesktopSave, exerciseSaveDestination, exerciseHostSaves, exerciseExternalDocumentSaves]) {
    const page = await browser.newPage({acceptDownloads: true});
    page.setDefaultTimeout(10000);
    try {
      await page.addInitScript((hasSavePicker) => {
        window.showOpenFilePicker = () => { throw new Error('The read/write picker must not be used to open a file'); };
        if (!hasSavePicker) window.showSaveFilePicker = undefined;
      }, test === exerciseSaveDestination);
      await test(page, fixture, artifactDir);
    } finally {
      await page.close();
    }
  }
}
