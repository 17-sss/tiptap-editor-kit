import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const content = '# Local document\n\nA **saved** equation: $x^2$.\n\n$$\n\\frac{a}{b}\n$$';
const markdownFile = {name: 'notes.md', mimeType: 'text/markdown', buffer: Buffer.from(content)};

function documentUI(page) {
  const bar = page.getByRole('group', {name: 'Document', exact: true});
  return {
    editor: page.locator('.ProseMirror'),
    dirty: bar.getByRole('img', {name: 'Unsaved changes'}),
    open: bar.getByRole('button', {name: 'Open', exact: true}),
    save: bar.getByRole('button', {name: 'Save', exact: true}),
    async saveAs() {
      await bar.getByRole('button', {name: 'Save options'}).click();
      await page.getByRole('menuitem', {name: 'Save as', exact: true}).click();
    },
  };
}

async function loadFile(page, ui, file) {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), ui.open.click()]);
  await chooser.setFiles(file);
}

async function download(page, action) {
  const [file] = await Promise.all([page.waitForEvent('download'), action()]);
  return {name: file.suggestedFilename(), buffer: await readFile(await file.path())};
}

async function verifyDocument(editor) {
  await editor.getByRole('heading', {name: 'Local document'}).waitFor();
  assert.equal(await editor.locator('strong').textContent(), 'saved');
  assert.equal(await editor.locator('.katex math').count(), 2);
}

async function exerciseDownloads(page, fixture) {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'showOpenFilePicker', {value: undefined});
    Object.defineProperty(window, 'showSaveFilePicker', {value: undefined});
  });
  await page.setViewportSize({width: 320, height: 800});
  await page.goto(fixture + '?files');
  const ui = documentUI(page);
  await ui.editor.getByText('Existing content').waitFor();
  await ui.editor.press('End');
  await page.keyboard.insertText(' Unsaved');
  await ui.dirty.waitFor();

  await loadFile(page, ui, markdownFile);
  const confirmation = page.getByRole('dialog', {name: 'Unsaved changes'});
  await confirmation.getByRole('button', {name: 'Cancel'}).click();
  await ui.editor.getByText('Existing content Unsaved').waitFor();
  await loadFile(page, ui, markdownFile);
  await confirmation.getByRole('button', {name: 'Discard and open'}).click();
  await verifyDocument(ui.editor);
  await ui.dirty.waitFor({state: 'hidden'});
  await ui.editor.press('ControlOrMeta+z');
  await verifyDocument(ui.editor);
  await loadFile(page, ui, {name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{')});
  await page.getByRole('alert').getByText('Could not open the file.').waitFor();
  await verifyDocument(ui.editor);

  const saved = await download(page, () => ui.editor.press('ControlOrMeta+s'));
  assert.equal(saved.name, 'notes.md');
  assert.match(saved.buffer.toString(), /# Local document/);
  await page.getByRole('status').getByText('Download started.').waitFor();

  const downloaded = [];
  for (const [format, extension] of [['json', '.json'], ['html', '.html'], ['markdown', '.md']]) {
    await ui.saveAs();
    const dialog = page.getByRole('dialog', {name: 'Save as'});
    const bounds = await dialog.boundingBox();
    assert.ok(bounds && bounds.x >= 0 && bounds.x + bounds.width <= 320);
    await dialog.getByLabel('File name').fill('copy-' + format);
    await dialog.getByLabel('Format').selectOption(format);
    const file = await download(page, () => dialog.getByRole('button', {name: 'Save', exact: true}).click());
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

async function exerciseDirectWrites(page, fixture) {
  await page.addInitScript(() => {
    window.fileWrites = [];
    window.pickerCalls = [];
    window.showOpenFilePicker = async () => [{name: 'existing.md', getFile: async () => new File(['# Existing file'], 'existing.md'), createWritable: () => stream('existing.md')}];
    window.showSaveFilePicker = async ({suggestedName}) => {
      window.pickerCalls.push(suggestedName);
      return {name: suggestedName, createWritable: () => stream(suggestedName)};
    };
    async function stream(name) {
      let value;
      return {write: async (source) => {value = source;}, close: async () => {window.fileWrites.push({name, value});}, abort: async () => {}};
    }
  });
  await page.goto(fixture + '?files');
  const ui = documentUI(page);
  await ui.open.click();
  await ui.editor.getByRole('heading', {name: 'Existing file'}).waitFor();
  await ui.save.click();
  await page.getByRole('status').getByText('Saved', {exact: true}).waitFor();
  await ui.saveAs();
  const dialog = page.getByRole('dialog', {name: 'Save as'});
  await dialog.getByLabel('File name').fill('new document');
  await dialog.getByLabel('Format').selectOption('json');
  await dialog.getByRole('button', {name: 'Save', exact: true}).click();
  await page.getByRole('status').getByText('Saved', {exact: true}).waitFor();
  await ui.save.click();
  const {fileWrites, pickerCalls} = await page.evaluate(() => ({fileWrites: window.fileWrites, pickerCalls: window.pickerCalls}));
  assert.deepEqual(pickerCalls, ['new document.json']);
  assert.deepEqual(fileWrites.map(({name}) => name), ['existing.md', 'new document.json', 'new document.json']);
  assert.match(fileWrites[0].value, /# Existing file/);
  assert.equal(JSON.parse(fileWrites[2].value).type, 'doc');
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
  await page.waitForFunction(() => document.querySelector('.tiptap-editor-document-bar')?.getAttribute('aria-busy') === 'false');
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

export async function smokeDocumentFiles(browser, url) {
  const fixture = new URL('markdown-editor.html', url).href;
  for (const test of [exerciseDownloads, exerciseDirectWrites, exerciseHostSaves]) {
    const page = await browser.newPage({acceptDownloads: true});
    page.setDefaultTimeout(10000);
    try {
      await test(page, fixture);
    } finally {
      await page.close();
    }
  }
}
