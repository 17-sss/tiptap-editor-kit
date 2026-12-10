import assert from 'node:assert/strict';

const file = {name: 'next.md', mimeType: 'text/markdown', buffer: Buffer.from('# Next')};
const fileInput = (page) => page.locator('input[type=file][accept*=md]');

export async function arrowUpCaret(page, fixture) {
  await page.setViewportSize({width: 800, height: 640});
  await page.goto(fixture + '?files');
  await page.getByLabel('Markdown source').fill(Array.from({length: 90}, (_, i) => 'Paragraph ' + i).join('\n\n'));
  await page.getByText('Load Markdown string').click();
  await page.locator('.ProseMirror p').nth(35).click();
  await page.keyboard.press('Home');
  await page.keyboard.press('Shift+End');
  await page.keyboard.press('Backspace');
  for (const height of ['auto', '400px']) {
    await page.locator('.tiptap-editor-root').evaluate((el, h) => { el.style.height = h; }, height);
    await page.locator('.ProseMirror p').nth(45).click();
    const pageTop = await page.evaluate(() => scrollY);
    for (let i = 1; i <= 16; i++) {
      await page.keyboard.press('ArrowUp');
      const {line, visible} = await page.evaluate(async () => {
        await new Promise(requestAnimationFrame);
        const selection = getSelection();
        const rangeRect = selection.getRangeAt(0).getBoundingClientRect();
        const rect = rangeRect.height ? rangeRect : selection.focusNode.querySelector('br').getBoundingClientRect();
        const bar = document.querySelector('[role=toolbar]').getBoundingClientRect();
        return {line: selection.focusNode.textContent, visible: rect.top >= bar.bottom && rect.bottom <= innerHeight};
      });
      assert.equal(line, i === 10 ? '' : 'Paragraph ' + (45 - i));
      assert.ok(visible, height + ': caret hidden on ' + line);
    }
    if (height !== 'auto') assert.equal(await page.evaluate(() => scrollY), pageTop);
  }
}

export async function stickyToolbar(page, fixture) {
  await page.setViewportSize({width: 320, height: 720});
  await page.goto(fixture + '?files');
  await page.getByLabel('Markdown source').fill(Array(90).fill('Paragraph').join('\n\n'));
  await page.getByText('Load Markdown string').click();
  const bar = page.getByRole('toolbar');
  const body = page.locator('.tiptap-editor-content-box');
  await body.getByText('Paragraph', {exact: true}).last().waitFor();
  await page.evaluate(() => window.scrollTo(0, 500));
  assert.ok(Math.abs((await bar.boundingBox()).y) <= 1);
  for (const height of ['400px', '100dvh']) {
    await page.locator('.tiptap-editor-root').evaluate((el, h) => { el.style.height = h; el.scrollIntoView(); }, height);
    const before = (await bar.boundingBox()).y;
    assert.ok(await body.evaluate(el => { el.scrollTop = 450; return el.scrollTop >= 450; }));
    assert.ok(Math.abs((await bar.boundingBox()).y - before) <= 1);
    await bar.getByRole('button', {name: 'Link', exact: true}).click();
    await page.getByRole('textbox', {name: 'Link URL'}).click();
    await page.keyboard.press('Escape');
    await bar.getByRole('button', {name: 'Insert formula'}).click();
    await page.getByRole('dialog').getByRole('button', {name: 'Cancel'}).click();
  }
}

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
