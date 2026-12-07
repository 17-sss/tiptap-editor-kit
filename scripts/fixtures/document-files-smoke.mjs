import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const content = '# Local document\n\nA **saved** equation: $x^2$.\n\n$$\n\\frac{a}{b}\n$$';
const markdownFile = {name: 'notes.md', mimeType: 'text/markdown', buffer: Buffer.from(content)};

function documentUI(page) {
  const toolbar = page.getByRole('toolbar', {name: 'Text editing tools'});
  const bar = toolbar.getByRole('group', {name: 'Document', exact: true});
  const saveAs = bar.getByRole('button', {name: 'Save as', exact: true});
  const more = bar.getByRole('button', {name: 'Save options', exact: true});
  return {
    toolbar,
    bar,
    editor: page.locator('.ProseMirror'),
    dirty: bar.getByRole('img', {name: 'Unsaved changes'}),
    open: bar.getByRole('button', {name: 'Open', exact: true}),
    save: bar.getByRole('button', {name: 'Save', exact: true}),
    saveAsButton: saveAs,
    more,
    async saveAs() {
      if (await saveAs.isVisible()) return saveAs.click();
      await more.click();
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

async function assertDocumentControlsFit(ui) {
  const toolbarBounds = await ui.toolbar.boundingBox();
  assert.ok(toolbarBounds);
  for (const control of [ui.open, ui.save, ui.more]) {
    const bounds = await control.boundingBox();
    assert.ok(bounds && bounds.x >= toolbarBounds.x && bounds.x + bounds.width <= toolbarBounds.x + toolbarBounds.width);
  }
}

async function exerciseDownloads(page, fixture, artifactDir) {
  await page.setViewportSize({width: 320, height: 800});
  await page.goto(fixture + '?files');
  const ui = documentUI(page);
  await ui.editor.getByText('Existing content').waitFor();
  await ui.more.waitFor();
  await ui.saveAsButton.waitFor({state: 'hidden'});
  await assertDocumentControlsFit(ui);
  await ui.editor.press('End');
  await page.keyboard.insertText(' Unsaved');
  await ui.dirty.waitFor();
  if (artifactDir) await ui.toolbar.screenshot({path: artifactDir + '/document-toolbar-320.png'});
  await ui.toolbar.getByRole('button', {name: 'Link', exact: true}).click();
  await ui.bar.waitFor({state: 'hidden'});
  await ui.toolbar.getByRole('button', {name: 'Back', exact: true}).click();
  await ui.dirty.waitFor();

  await loadFile(page, ui, markdownFile);
  const confirmation = page.getByRole('dialog', {name: 'Open', exact: true});
  await confirmation.getByRole('button', {name: 'Cancel'}).click();
  await ui.editor.getByText('Existing content Unsaved').waitFor();
  await loadFile(page, ui, markdownFile);
  await confirmation.getByRole('button', {name: 'Discard and open'}).click();
  await verifyDocument(ui.editor);
  await ui.bar.getByText('notes.md', {exact: true}).waitFor();
  await ui.more.click();
  await page.getByRole('menu').getByText('notes.md', {exact: true}).waitFor();
  await page.keyboard.press('Escape');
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
  await ui.more.waitFor({state: 'hidden'});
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
  await ui.more.waitFor();
  await ui.saveAsButton.waitFor({state: 'hidden'});
  await assertDocumentControlsFit(ui);
  await root.evaluate((element) => element.style.removeProperty('width'));
  await ui.saveAsButton.waitFor();

  await ui.save.click();
  const dialog = page.getByRole('dialog', {name: 'Save', exact: true});
  await dialog.getByLabel('File name').fill('notes');
  await dialog.getByLabel('Format').selectOption('json');
  const first = await download(page, () => dialog.getByRole('button', {name: 'Download', exact: true}).click());
  assert.equal(first.name, 'notes.json');
  await ui.editor.press('End');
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

export async function smokeDocumentFiles(browser, url, artifactDir) {
  const fixture = new URL('markdown-editor.html', url).href;
  for (const test of [exerciseDownloads, exerciseDesktopSave, exerciseSaveDestination, exerciseHostSaves]) {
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
