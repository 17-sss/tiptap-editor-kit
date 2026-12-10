import assert from 'node:assert/strict';

const file = {name: 'next.md', mimeType: 'text/markdown', buffer: Buffer.from('# Next')};
const fileInput = (page) => page.locator('input[type=file][accept*=md]');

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
