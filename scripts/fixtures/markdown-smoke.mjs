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
  assert.deepEqual(result.roundTrips.json.content, result.original);
  assert.deepEqual(result.roundTrips.html.content, result.original);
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

async function dropFiles(target, files, offset) {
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
  await page.waitForFunction((html) => document.querySelector('[data-testid="markdown-html"]')?.textContent === html, expected.html);
  assert.equal(await page.getByTestId('markdown-html').textContent(), expected.html);
  assert.deepEqual(JSON.parse(await page.getByTestId('markdown-json').textContent()), expected.json);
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

  for (const [fragment, expected] of [
    ['[docs][guide]\n\n[guide]: /guide', '<a'],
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
