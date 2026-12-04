import assert from 'node:assert/strict';

const source = '# Markdown document\r\n\r\nFirst line  \r\nsecond line and [docs][guide].\r\n\r\n[guide]: /guide';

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
  } finally {
    await page.close();
  }
}
