import assert from 'node:assert/strict';

const file = {name: 'next.md', mimeType: 'text/markdown', buffer: Buffer.from('# Next')};
const fileInput = (page) => page.locator('input[type=file][accept*=md]');

export async function mathOverflow(page, fixture) {
  await page.setViewportSize({width: 320, height: 700});
  await page.goto(fixture);
  await page.getByLabel('Markdown source').fill(['$$', String.raw`\frac{a}{b}=\sqrt{x^2+y^2}`, '$$', '', '$$', Array(60).fill('x').join('+'), '$$'].join('\n'));
  await page.getByText('Load Markdown string').click();
  const blocks = page.locator('.ProseMirror [data-type="block-math"]');
  await blocks.nth(1).waitFor();
  await page.evaluate(() => document.fonts.ready);
  for (const [i, block] of (await blocks.all()).entries()) {
    const size = await block.evaluate(el => {
      const rect = el.getBoundingClientRect();
      const glyphs = [...el.querySelectorAll('.katex-html .mord')].map(node => node.getBoundingClientRect());
      return {wide: el.scrollWidth > el.clientWidth, visible: glyphs.length > 0 && glyphs.every(g => g.top >= rect.top && g.bottom <= rect.bottom), y: getComputedStyle(el).overflowY};
    });
    assert.deepEqual(size, {wide: i === 1, visible: true, y: 'hidden'});
  }
}

export async function lateOpen(page, fixture) {
  await page.goto(fixture + '?files');
  await page.evaluate(() => {
    const read = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = async function () {
      if (this.name === 'slow.md') await new Promise(resolve => { window.finishRead = resolve; });
      return read.call(this);
    };
  });
  await fileInput(page).setInputFiles({...file, name: 'slow.md', buffer: Buffer.from('# Stale')});
  await page.waitForFunction(() => Boolean(window.finishRead));
  const toggle = page.getByText('Toggle view only');
  await toggle.click();
  await toggle.click();
  await fileInput(page).setInputFiles(file);
  await page.locator('.ProseMirror h1').getByText('Next', {exact: true}).waitFor();
  await page.evaluate(async () => { window.finishRead(); await new Promise(requestAnimationFrame); });
  assert.equal(await page.locator('.ProseMirror h1').innerText(), 'Next');
}

export async function toggleControls(page, fixture) {
  await page.goto(fixture + '?files');
  await fileInput(page).setInputFiles(file);
  const name = page.locator('.tiptap-editor-document-name').getByText(file.name);
  await name.waitFor();
  await page.locator('.ProseMirror').fill('Unsaved draft');
  const toggle = page.getByText('Toggle file controls');
  await toggle.click();
  await name.waitFor({state: 'detached'});
  await toggle.click();
  await name.waitFor();
  await page.locator('.tiptap-editor-document-dirty').waitFor();
  await fileInput(page).setInputFiles(file);
  await page.getByRole('dialog').getByText('Cancel').click();
  assert.equal((await page.locator('.ProseMirror').innerText()).trim(), 'Unsaved draft');
}

export async function documentBaseline(page, fixture) {
  await page.goto(fixture + '?files');
  const editor = page.locator('.ProseMirror');
  await editor.getByText('Existing content').waitFor();
  await page.getByText('New blank document').click();
  assert.equal(await page.locator('.tiptap-editor-document-dirty').count(), 0);
  await editor.fill('Existing content');
  await page.locator('.tiptap-editor-document-dirty').waitFor();
  await fileInput(page).setInputFiles(file);
  await page.getByRole('dialog').getByText('Cancel').click();
  assert.equal(await editor.innerText(), 'Existing content');
}
