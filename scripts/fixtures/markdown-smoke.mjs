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

export async function smokeMarkdown(browser, url) {
  const page = await browser.newPage();
  try {
    const fixture = new URL('markdown-editor.html', url);
    await page.goto(fixture.href + '?initial');
    const editor = page.locator('.ProseMirror');
    await editor.getByRole('heading', {name: 'Initial Markdown'}).waitFor();

    await page.goto(fixture.href);
    await editor.getByText('Existing content').waitFor();
    await page.getByLabel('Markdown source').fill(source);
    await page.getByRole('button', {name: 'Load Markdown string'}).click();
    await editor.getByRole('heading', {name: 'Markdown document'}).waitFor();
    assert.equal(await editor.locator('p br:not(.ProseMirror-trailingBreak)').count(), 1);
    assert.equal(await editor.getByRole('link', {name: 'docs'}).getAttribute('href'), '/guide');

    await page.getByRole('button', {name: 'New blank document'}).click();
    await editor.getByRole('heading').waitFor({state: 'detached'});
    const fileButton = page.getByRole('button', {name: 'Insert Markdown file'});
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), fileButton.click()]);
    await chooser.setFiles({name: 'notes.MD', mimeType: 'text/markdown', buffer: Buffer.from('\uFEFF' + source)});
    await editor.getByRole('heading', {name: 'Markdown document'}).waitFor();
    assert.equal(await editor.getByRole('link', {name: 'docs'}).getAttribute('href'), '/guide');
    assert.match(await page.getByTestId('markdown-html').textContent(), /First line<br>second line/);

    const fileInput = page.locator('input[accept=".md,.markdown"]');
    const saved = await page.getByTestId('markdown-json').textContent();
    await fileInput.setInputFiles({name: 'wrong.csv', mimeType: 'text/csv', buffer: Buffer.from('# ignored')});
    await page.getByRole('alert').getByText('Choose a .md or .markdown file.').waitFor();
    await fileInput.setInputFiles({name: 'broken.md', mimeType: 'text/markdown', buffer: Buffer.from([0xff])});
    await page.getByRole('alert').getByText('Could not load Markdown.').waitFor();
    assert.equal(await page.getByTestId('markdown-json').textContent(), saved);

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
    await page.getByRole('button', {name: 'Formula', exact: true}).click();
    const editorDialog = page.getByRole('dialog', {name: 'Edit formula'});
    await editorDialog.waitFor({timeout: 3000});
    const dialogBox = await editorDialog.boundingBox();
    assert.ok(dialogBox && dialogBox.x >= 0 && dialogBox.x + dialogBox.width <= 320);
    assert.equal(await editorDialog.getByRole('textbox', {name: 'LaTeX formula'}).inputValue(), 'x^2');
    await editorDialog.getByRole('textbox', {name: 'LaTeX formula'}).fill('x^3');
    await editorDialog.getByRole('button', {name: 'Apply'}).click();
    await inlineMath.locator('math msup').getByText('3', {exact: true}).waitFor();
    assert.match(await page.getByTestId('markdown-html').textContent(), /data-latex="x\^3"/);
    assert.match(await page.getByTestId('markdown-json').textContent(), /"latex":"x\^3"/);
  } finally {
    await page.close();
  }
}
