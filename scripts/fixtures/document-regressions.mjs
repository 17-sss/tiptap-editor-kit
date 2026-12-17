import assert from 'node:assert/strict';
import {dropFiles} from './markdown-smoke.mjs';

const file = {name: 'next.md', mimeType: 'text/markdown', buffer: Buffer.from('# Next')};
const fileInput = (page) => page.locator('input[type=file][accept*=md]');

export async function namedThemes(page, fixture) {
  await page.emulateMedia({colorScheme: 'dark'});
  await page.goto(fixture + '?theme-options&named');
  const roots = page.locator('.tiptap-editor-root');
  async function check(index, base, name, color) {
    const root = roots.nth(index);
    await root.and(page.locator('[data-theme="' + base + '"][data-theme-name="' + name + '"]')).waitFor();
    assert.equal(await root.locator('.tiptap-editor-content-box').evaluate(el => getComputedStyle(el).backgroundColor), color);
    assert.equal(await root.locator('.tiptap-editor-theme-toggle').count(), 0);
  }
  await check(0, 'dark', 'ocean', 'rgb(16, 51, 68)');
  await check(1, 'light', 'ocean', 'rgb(255, 238, 204)');
  assert.equal(await roots.first().locator('pre').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(35, 69, 103)');
  await page.emulateMedia({colorScheme: 'light'});
  await check(0, 'light', 'light', 'rgb(250, 238, 238)');
  await page.getByRole('button', {name: 'ocean', exact: true}).click();
  await check(0, 'dark', 'ocean', 'rgb(16, 51, 68)');
  await page.getByRole('button', {name: 'missing', exact: true}).click();
  await check(0, 'light', 'light', 'rgb(250, 238, 238)');
  await check(1, 'light', 'ocean', 'rgb(255, 238, 204)');
}

export async function codePalette(page, fixture) {
  await page.goto(fixture + '?theme-options');
  await page.getByRole('button', {name: 'fixed', exact: true}).click();
  const root = page.locator('.tiptap-editor-root');
  const css = (selector, property) => root.locator(selector).first().evaluate((el, key) => getComputedStyle(el)[key], property);
  assert.equal(await css('.ProseMirror pre', 'backgroundColor'), 'rgb(52, 86, 120)');
  assert.equal(await css('code', 'color'), 'rgb(171, 205, 239)');
  assert.equal(await css('.hljs-keyword', 'color'), 'rgb(254, 220, 186)');
  const trigger = '.tiptap-editor-code-block-language-trigger';
  assert.equal(await css(trigger + ' > svg', 'color'), 'rgb(170, 187, 204)');
  assert.equal(await css(trigger + ' > span', 'color'), 'rgb(255, 255, 255)');
  await root.locator(trigger).click();
  assert.equal(await css(trigger, 'backgroundColor'), 'rgb(32, 48, 64)');
  assert.equal(await css('.tiptap-editor-code-block-language-content', 'backgroundColor'), 'rgb(32, 48, 64)');
}

export async function languageCopyOptions(page, fixture) {
  await page.goto(fixture + '?code-options');
  const ts = page.locator('pre[data-language="typescript"]');
  const mermaid = page.locator('.tiptap-mermaid-block');
  const copy = '.tiptap-code-copy-button, .tiptap-mermaid-copy-button';
  await ts.locator('.hljs-keyword').waitFor();
  assert.equal((await ts.locator('.tiptap-editor-code-block-language-trigger').innerText()).trim(), 'TypeScript');
  const serialized = await page.locator('.ProseMirror').evaluate(({editor}) => ({
    language: editor.getJSON().content[0].attrs.language, markdown: editor.getMarkdown(),
  }));
  assert.equal(serialized.language, 'ts');
  assert.match(serialized.markdown, /^`{3}ts\n/);
  assert.equal(await ts.locator(copy).count(), 0);
  assert.equal(await mermaid.locator(copy).count(), 0);
  await page.getByText('Viewer', {exact: true}).click();
  await mermaid.locator('.tiptap-mermaid-preview svg').waitFor();
  assert.equal(await mermaid.locator('.tiptap-mermaid-header, [data-hide-header], button').count(), 0);
  assert.equal(await ts.locator('button').count(), 0);
  await page.locator('pre[data-language="java"]').locator(copy).waitFor();
  await page.getByText('Toggle copy', {exact: true}).click();
  await ts.locator(copy).waitFor();
  await mermaid.locator(copy).waitFor();
}

export async function blockedThemeCookies(page, fixture) {
  await page.addInitScript(() => {
    window.themeCookieReads = 0;
    Object.defineProperty(document, 'cookie', {
      get() { window.themeCookieReads++; throw new DOMException('Blocked', 'SecurityError'); },
      set() { throw new DOMException('Blocked', 'SecurityError'); },
    });
  });
  await page.emulateMedia({colorScheme: 'light'});
  await page.goto(fixture + '?theme-options');
  await page.locator('.tiptap-editor-root[data-theme="light"]').waitFor();
  assert.equal(await page.evaluate(() => window.themeCookieReads), 0);
  await page.goto(fixture + '?files');
  await page.locator('.tiptap-editor-root[data-theme="dark"] .tiptap-editor-theme-toggle').click();
  await page.locator('.tiptap-editor-root[data-theme="light"]').waitFor();
}

export async function themeOptions(page, fixture) {
  await page.emulateMedia({colorScheme: 'light'});
  await page.goto(fixture + '?theme-options');
  const toggle = page.locator('.tiptap-editor-theme-toggle');
  const click = name => page.getByRole('button', {name, exact: true}).click();
  const check = async (theme, visible) => {
    const root = page.locator('.tiptap-editor-root[data-theme="' + theme + '"]');
    await root.waitFor();
    assert.equal(await toggle.count(), Number(visible));
    assert.equal(await root.locator('.tiptap-editor-content-box').evaluate(el => getComputedStyle(el).backgroundColor),
      theme === 'light' ? 'rgb(250, 238, 238)' : 'rgb(18, 52, 86)');
  };
  await check('light', false);
  await page.emulateMedia({colorScheme: 'dark'});
  await check('dark', false);
  await click('fixed');
  await check('light', false);
  await click('controlled');
  await check('dark', true);
  await toggle.click();
  await check('light', true);
  await click('Host dark');
  await check('dark', true);
  await click('Viewer');
  await check('dark', true);
  await click('Hide toggle');
  await check('dark', false);
  const padding = await page.locator('.ProseMirror').evaluate(el => {
    const style = getComputedStyle(el);
    return [style.paddingTop, style.paddingBottom];
  });
  assert.equal(padding[0], padding[1]);
  assert.equal(await page.evaluate(() => document.cookie), '');
  await click('Viewer');
  await click('Hide toggle');
  await click('manual');
  await toggle.click();
  await check('light', true);
}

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

export async function caretAtParagraphBoundary(page, fixture) {
  await page.setViewportSize({width: 800, height: 640});
  for (const height of ['auto', '400px']) {
    for (const key of ['ArrowLeft', 'Shift+ArrowUp', 'Backspace']) {
      await page.goto(fixture + '?files');
      await page.getByLabel('Markdown source').fill(Array.from({length: 90}, (_, i) => 'Line ' + i).join('\n\n'));
      await page.getByText('Load Markdown string').click();
      await page.locator('.tiptap-editor-root').evaluate((el, h) => { el.style.height = h; }, height);
      await page.locator('.ProseMirror p').nth(45).click();
      const pageTop = await page.evaluate(() => scrollY);
      for (let i = 1; i <= 16; i++) {
        if (key !== 'Shift+ArrowUp') await page.keyboard.press('Home');
        await page.keyboard.press(key);
        const result = await page.evaluate(async () => {
          await new Promise(requestAnimationFrame);
          const s = getSelection();
          const r = document.createRange();
          r.setStart(s.focusNode, s.focusOffset);
          r.collapse(true);
          const rect = r.getBoundingClientRect();
          return {
            visible: rect.top >= document.querySelector('[role=toolbar]').getBoundingClientRect().bottom,
            text: s.focusNode.textContent,
            selected: !s.isCollapsed,
          };
        });
        assert.ok(result.visible, height + ': ' + key + ' hid caret on step ' + i);
        const lines = key === 'Backspace' ? i + 1 : 1;
        assert.equal(result.text, Array.from({length: lines}, (_, j) => 'Line ' + (45 - i + j)).join(''));
        assert.equal(result.selected, key.startsWith('Shift'));
      }
      if (height !== 'auto') assert.equal(await page.evaluate(() => scrollY), pageTop);
      if (key === 'Backspace') {
        const paragraphs = page.locator('.ProseMirror p');
        const mergedCount = await paragraphs.count();
        await page.keyboard.press('ControlOrMeta+z');
        assert.ok(await paragraphs.count() > mergedCount);
        await page.keyboard.press('ControlOrMeta+Shift+z');
        assert.equal(await paragraphs.count(), mergedCount);
      }
    }
  }
  await page.locator('.tiptap-editor-root').evaluate(el => { el.style.height = 'auto'; });
  await page.locator('.ProseMirror p').nth(10).click();
  const before = await page.evaluate(() => scrollY);
  await page.mouse.wheel(0, 600);
  await page.waitForFunction(y => scrollY >= y + 500, before);
  const reading = await page.evaluate(() => scrollY);
  await page.keyboard.press('Shift');
  await page.evaluate(() => new Promise(requestAnimationFrame));
  assert.equal(await page.evaluate(() => scrollY), reading);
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

export async function readOnlyTables(page, fixture, artifactDir) {
  const content = '<p><a href="/before">Before table</a></p>' +
    '<table><tr><th>A</th></tr><tr><td>1</td></tr></table>' +
    '<table><tr><th colwidth="360">Left</th><th colwidth="400">Right</th></tr>' +
    '<tr><td colwidth="360">A</td><td colwidth="400">B</td></tr></table><p>After</p>';
  await page.setViewportSize({width: 340, height: 800});
  await page.goto(fixture + '?files');
  const editor = page.locator('.ProseMirror');
  const wrappers = editor.locator('[data-node=table]');
  const wide = wrappers.last();
  const toggle = () => page.getByText('Toggle view only').click();
  const snapshot = () => editor.evaluate(({editor}) => editor.getJSON());
  await editor.evaluate(({editor}, html) => editor.commands.setContent(html), content);
  const original = await snapshot();
  assert.equal(await wrappers.count(), 2);
  assert.equal(await wide.getAttribute('tabindex'), null);
  await toggle();
  const region = editor.getByRole('region', {name: 'Scrollable table'});
  await region.waitFor();
  assert.equal(await region.count(), 1);
  assert.equal(await wrappers.first().getAttribute('tabindex'), null);
  assert.ok(await region.evaluate((el) => el.scrollWidth >= 760 && el.clientWidth < 340));
  await editor.getByRole('link', {name: 'Before table'}).focus();
  await page.keyboard.press('Tab');
  assert.ok(await region.evaluate((el) => el === document.activeElement && el.matches(':focus-visible')));
  await page.waitForFunction(() =>
    getComputedStyle(document.activeElement).outlineColor !== 'rgba(0, 0, 0, 0)');
  for (let key = 0; key < 7; key++) await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => document.querySelector('.ProseMirror [role=region]')?.scrollLeft > 210);
  assert.ok(await editor.evaluate((el) => el.scrollLeft === 0 && el.scrollWidth <= el.clientWidth && !window.scrollX));
  if (artifactDir) await page.screenshot({path: artifactDir + '/table-scroll-340.png'});
  for (let key = 0; key < 7; key++) await page.keyboard.press('ArrowLeft');
  await page.waitForFunction(() => document.querySelector('.ProseMirror [role=region]')?.scrollLeft === 0);
  await page.setViewportSize({width: 1150, height: 800});
  await region.waitFor({state: 'detached'});
  assert.equal(await wide.getAttribute('tabindex'), null);
  await page.setViewportSize({width: 340, height: 800});
  await region.waitFor();
  await toggle();
  assert.equal(await wide.getAttribute('tabindex'), null);
  assert.equal(await wide.getAttribute('role'), null);
  assert.deepEqual(await snapshot(), original);

  await page.goto(new URL('editor-lifecycle.html?uploads', fixture).href);
  await page.getByText('Toggle lock').click();
  await editor.evaluate(({editor}, html) => editor.commands.setContent(html), content);
  await editor.getByRole('region', {name: '가로로 스크롤할 수 있는 표'}).waitFor();
  await page.getByText('Toggle lock').click();
  assert.equal(await wide.getAttribute('tabindex'), null);
  await wide.locator('td').first().click();
  await page.keyboard.press('Tab');
  assert.ok(await wide.locator('td').last().evaluate((cell) => cell.contains(getSelection().anchorNode)));
}

export async function resizeAfterPreview(page, fixture) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(fixture + '?files&viewer');
  const editor = page.locator('.ProseMirror');
  const toggle = page.getByText('Toggle view only');
  const handles = editor.locator('.column-resize-handle');
  const firstCell = editor.locator('td').first();
  const widths = () => editor.evaluate(({editor}) =>
    editor.getJSON().content[0].content.map((row) => row.content.map((cell) => cell.attrs.colwidth[0])));
  const edge = async () => {
    const {x, y, width} = await firstCell.boundingBox();
    await page.mouse.move(x + width - 2, y + 12);
    return {x: x + width - 2, y: y + 12};
  };
  const startDrag = async () => {
    const {x, y} = await edge();
    assert.equal(await handles.count(), 2);
    await page.mouse.down();
    await page.mouse.move(x + 36, y, {steps: 8});
    return {x, y};
  };
  const loadTable = () => editor.evaluate(({editor}) => {
    editor.commands.setContent('<table><tr><th colwidth="180">A</th><th colwidth="260">B</th></tr>' +
      '<tr><td colwidth="180">1</td><td colwidth="260">2</td></tr></table><p>End</p>', {emitUpdate: false});
    editor.commands.closeHistoryGroup();
  });
  await loadTable();
  assert.equal(await editor.getAttribute('contenteditable'), 'false');
  const original = await widths();
  await edge();
  assert.equal(await handles.count(), 0);
  await toggle.click();
  await startDrag();
  await page.mouse.up();
  const resized = [[216, 260], [216, 260]];
  assert.deepEqual(await widths(), resized);

  // The host can switch to preview before the pointer is released.
  const next = await startDrag();
  assert.equal(await firstCell.evaluate((cell) => cell.offsetWidth), 252);
  await toggle.evaluate((el) => el.click());
  await page.locator('.ProseMirror[contenteditable="false"]').waitFor();
  await page.mouse.move(next.x + 50, next.y);
  await page.mouse.up();
  assert.equal(await handles.count(), 0);
  assert.deepEqual(await widths(), resized);
  assert.equal(await firstCell.evaluate((cell) => cell.offsetWidth), 216);
  await toggle.click();
  await editor.press('Control+z');
  assert.deepEqual(await widths(), original);
  await editor.press('Control+Shift+z');
  assert.deepEqual(await widths(), resized);

  const last = await startDrag();
  await page.getByText('New blank document').evaluate((el) => el.click());
  await editor.locator('table').waitFor({state: 'detached'});
  await page.mouse.move(last.x + 40, last.y);
  await page.mouse.up();
  assert.equal(await editor.evaluate(({editor}) => editor.isEmpty && !editor.can().undo()), true);

  await page.goto(new URL('editor-lifecycle.html?uploads', fixture).href);
  await loadTable();
  const instance = await editor.evaluateHandle(({editor}) => editor);
  const unmounted = await startDrag();
  await page.getByText('Unmount').evaluate((el) => el.click());
  await page.waitForFunction((editor) => editor.isDestroyed, instance);
  await page.mouse.move(unmounted.x + 50, unmounted.y);
  await page.mouse.up();
  assert.deepEqual(errors, []);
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

async function pauseSlowFile(page) {
  await page.evaluate(() => {
    const read = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = async function () {
      if (this.name === 'slow.md') await new Promise(resolve => { window.finishRead = resolve; });
      return read.call(this);
    };
  });
}

export async function dropBoundaries(page, fixture) {
  await page.goto(fixture);
  const editor = page.locator('.ProseMirror');
  const snapshot = () => editor.evaluate(({editor}) => editor.getJSON().content);
  const drop = (target, offset) => dropFiles(target, [{name: 'plain.md', source: 'added'}], offset);
  for (const [target, block] of [
    ['hr', '<hr>'],
    ['[data-type=block-math]', '<div data-type="block-math" data-latex="x"></div>'],
    ['img', '<img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==" width="60" height="40" alt="Example">'],
  ]) {
    await editor.evaluate(({editor}, block) => editor.commands.setContent('<p>before</p>' + block + '<p>after</p>'), block);
    await editor.locator('p').last().click();
    const original = await snapshot();
    assert.equal(await drop(editor.locator(target).first()), true);
    await editor.getByText('added', {exact: true}).waitFor();
    const nodes = await snapshot();
    const index = nodes.findIndex(node => node.type === 'paragraph' && node.content?.[0].text === 'added');
    assert.ok(index === 1 || index === 2, target);
    nodes.splice(index, 1);
    assert.deepEqual(nodes, original, target);
    await page.keyboard.press('ControlOrMeta+z');
    assert.deepEqual(await snapshot(), original);
  }

  // A plain file dropped inside a link must not acquire the destination URL.
  await editor.evaluate(({editor}) => editor.commands.setContent('<p><a href="/docs">ABCD</a></p>'));
  assert.equal(await drop(editor.locator('a'), 2), true);
  await editor.getByText('ABaddedCD').waitFor();
  assert.deepEqual(await editor.locator('a').allTextContents(), ['AB', 'CD']);
}

export async function lateDrop(page, fixture) {
  await page.goto(fixture);
  await pauseSlowFile(page);
  const editor = page.locator('.ProseMirror');
  const field = page.getByLabel('Markdown source', {exact: true});
  const first = editor.locator('p').first();
  const last = editor.locator('p').last();
  async function startDrop(source = 'demo ') {
    await editor.evaluate(({editor}) => editor.commands.setContent('<p>insert here</p><p>other line</p>'));
    await first.click();
    await page.keyboard.press('Home');
    await page.evaluate(() => { window.finishRead = undefined; });
    assert.equal(await dropFiles(first, [{name: 'slow.md', source}], 7), true);
    await page.waitForFunction(() => Boolean(window.finishRead));
  }
  async function finishDrop() {
    await page.evaluate(() => window.finishRead());
    await editor.getByText(/insert demo here/).waitFor();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.keyboard.insertText('draft');
  }

  await startDrop();
  await field.focus();
  await finishDrop();
  assert.equal(await field.inputValue(), 'draft');

  await startDrop();
  await last.click();
  await page.keyboard.press('End');
  await page.keyboard.press('Shift+Home');
  await page.waitForFunction(() => getSelection().toString() === 'other line');
  await finishDrop();
  assert.equal(await last.textContent(), 'draft');

  await startDrop();
  await last.click();
  await page.keyboard.press('End');
  await page.keyboard.press('ControlOrMeta+b');
  await finishDrop();
  assert.equal(await first.locator('strong').count(), 0);
  assert.equal(await last.locator('strong').textContent(), 'draft');

  await startDrop('**demo** ');
  await finishDrop();
  assert.equal(await first.textContent(), 'insert demo drafthere');
  await page.keyboard.press('ControlOrMeta+z');
  assert.equal(await first.textContent(), 'insert demo here');
  await page.keyboard.press('ControlOrMeta+z');
  assert.equal(await first.textContent(), 'insert here');
  await page.keyboard.press('ControlOrMeta+Shift+z');
  assert.equal(await first.textContent(), 'insert demo here');

  await startDrop();
  await last.click();
  await page.keyboard.press('End');
  await page.keyboard.insertText(' changed');
  await page.evaluate(() => window.finishRead());
  await page.getByRole('alert').getByText('The document changed. The dropped file was not inserted.').waitFor();
  assert.deepEqual(await editor.locator('p').allTextContents(), ['insert here', 'other line changed']);
}

export async function lateOpen(page, fixture) {
  await page.goto(fixture + '?files');
  await pauseSlowFile(page);
  await fileInput(page).setInputFiles({...file, name: 'slow.md', buffer: Buffer.from('# Stale')});
  await page.waitForFunction(() => Boolean(window.finishRead));
  const toggle = page.getByText('Toggle view only');
  await toggle.click();
  await toggle.click();
  await fileInput(page).setInputFiles(file);
  await page.locator('.ProseMirror h1').getByText('Next', {exact: true}).waitFor();
  await page.evaluate(async () => { window.finishRead(); await new Promise(requestAnimationFrame); });
  assert.equal(await page.locator('.ProseMirror h1').innerText(), 'Next');

  // A completed file read must not redirect text being typed into another control.
  await page.evaluate(() => { window.finishRead = undefined; });
  await fileInput(page).setInputFiles({...file, name: 'slow.md', buffer: Buffer.from('# Slow')});
  await page.waitForFunction(() => Boolean(window.finishRead));
  const field = page.getByLabel('Markdown source', {exact: true});
  await field.focus();
  await page.evaluate(() => window.finishRead());
  await page.locator('.ProseMirror h1').getByText('Slow', {exact: true}).waitFor();
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await page.keyboard.type('draft');
  assert.equal(await field.inputValue(), 'draft');
  assert.equal(await page.locator('.ProseMirror h1').innerText(), 'Slow');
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

export async function saveHistory(page, fixture) {
  await page.goto(fixture + '?files&host=defer');
  const editor = page.locator('.ProseMirror');
  const dirty = page.locator('.tiptap-editor-document-dirty');
  await fileInput(page).setInputFiles({...file, buffer: Buffer.from('초기')});
  await editor.getByText('초기').waitFor();
  await editor.press('End');
  // A single turn keeps both edits well inside the default history grouping window.
  const result = await editor.evaluate((el) => {
    const e = el.editor;
    e.commands.setTextSelection(3);
    e.commands.insertContent('A');
    const before = [e.state.selection.toJSON(), el.parentElement.parentElement.scrollTop];
    el.dispatchEvent(new KeyboardEvent('keydown', {key: 's', ctrlKey: true, bubbles: true, cancelable: true}));
    const after = [e.state.selection.toJSON(), el.parentElement.parentElement.scrollTop];
    e.commands.insertContent('B');
    return {before, after};
  });
  assert.deepEqual(result.before, result.after);
  assert.equal(await editor.innerText(), '초기AB');
  const data = JSON.parse(await page.getByTestId('document-host-save').textContent()).data;
  assert.equal(data.markdown.trim(), '초기A');
  assert.equal(data.json.content[0].content[0].text, '초기A');
  assert.match(data.html, /초기A<\/p>/);
  await page.evaluate(() => window.dispatchEvent(new Event('test-finish-save')));
  await dirty.waitFor();
  for (const [key, text] of [['Control+z', '초기A'], ['Control+z', '초기'], ['Control+Shift+z', '초기A'], ['Control+Shift+z', '초기AB']]) {
    await editor.press(key);
    assert.equal(await editor.innerText(), text);
    assert.equal(await dirty.count(), Number(text !== '초기A'));
  }

  const selection = await editor.evaluate((el) => {
    const e = el.editor;
    e.commands.setTextSelection({from: 1, to: 3});
    return e.state.selection.toJSON();
  });
  await editor.press('Control+Shift+s');
  assert.deepEqual(await editor.evaluate((el) => el.editor.state.selection.toJSON()), selection);
  assert.equal(await editor.locator('s').count(), 0);
  await page.locator('.tiptap-editor-document-controls[aria-busy=true]').waitFor();
  await page.getByText('New blank document').click();
  await editor.fill('New document');
  await page.evaluate(() => window.dispatchEvent(new Event('test-finish-save')));
  await dirty.waitFor();
  assert.equal(await page.locator('.tiptap-editor-document-notice').count(), 0);
  await editor.press('Control+z');
  assert.equal((await editor.innerText()).trim(), '');
  assert.equal(await editor.evaluate((el) => el.editor.can().undo()), false);
}

export async function customSaveHistory(page, fixture) {
  await page.goto(fixture);
  const editor = page.locator('.ProseMirror');
  assert.equal(await page.locator('.tiptap-editor-document-controls').count(), 0);
  await editor.locator('p').click();
  await page.keyboard.press('End');
  await page.keyboard.type('A');
  const save = page.getByRole('button', {name: 'Save HTML and JSON'});
  const snapshot = await save.evaluate((button) => {
    const e = document.querySelector('.ProseMirror').editor;
    const position = e.state.selection.toJSON();
    button.click();
    const afterSave = e.state.selection.toJSON();
    e.commands.insertContent('B');
    return {position, afterSave, saved: JSON.parse(localStorage.getItem('markdown-smoke-document')).html};
  });
  assert.deepEqual(snapshot.afterSave, snapshot.position);
  assert.equal(snapshot.saved, '<p>Existing contentA</p>');
  for (const [key, suffix] of [['Control+z', 'A'], ['Control+z', ''], ['Control+Shift+z', 'A'], ['Control+Shift+z', 'AB']]) {
    await editor.press(key);
    assert.equal(await editor.innerText(), 'Existing content' + suffix);
  }
}

export async function saveDuringComposition(page, fixture) {
  await page.goto(fixture + '?host=save');
  const editor = page.locator('.ProseMirror');
  const result = page.getByTestId('document-host-save');
  const session = await page.context().newCDPSession(page);
  await editor.locator('p').click();
  await page.keyboard.press('End');
  for (const [text, key] of [['ㅎ', 'Control+s'], ['하', 'Meta+Shift+s']]) {
    await session.send('Input.imeSetComposition', {text, selectionStart: 1, selectionEnd: 1});
    await page.keyboard.press(key);
    assert.equal(await result.textContent(), '');
    assert.equal(await editor.locator('s').count(), 0);
  }
  await session.send('Input.insertText', {text: '한'});
  await session.detach();
  await page.keyboard.press('Control+s');
  const saved = JSON.parse(await result.textContent());
  assert.equal(saved.action, 'save');
  assert.equal(saved.data.markdown.trim(), 'Existing content한');
}

export async function savedContentEcho(page, fixture) {
  const editor = page.locator('.ProseMirror');
  const waitForSave = () => page.locator('.tiptap-editor-document-controls[aria-busy=true]').waitFor();
  const finishSave = async () => {
    await page.evaluate(() => window.dispatchEvent(new Event('test-finish-save')));
    await page.locator('.tiptap-editor-document-controls[aria-busy=false]').waitFor();
  };
  const waitForEcho = (count) => page.locator('[data-reflections="' + count + '"]').waitFor({state: 'attached'});
  const reflectSave = async (count) => {
    await page.evaluate(() => window.dispatchEvent(new Event('test-reflect-save')));
    await waitForEcho(count);
  };
  const formats = ['markdown', 'html', 'json', 'json-reordered', 'json-defaults'];
  for (const query of [...formats, ...formats.map((format) => format + '&transition')]) {
    const format = query.split('&')[0];
    await page.goto(fixture + '?files&host=defer&echo=' + query);
    await editor.locator('p').click();
    await page.keyboard.press('End');
    await page.keyboard.type('A');
    await page.keyboard.press(format === 'json' || format === 'json-defaults' ? 'Control+Shift+s' : 'Control+s');
    await waitForSave();
    await page.keyboard.type('B');
    await finishSave();
    await waitForEcho(1);
    assert.equal(await editor.innerText(), 'Existing contentAB', query);
    assert.equal(await page.locator('.tiptap-editor-document-dirty').count(), 1);
    await editor.press('Control+z');
    assert.equal(await editor.innerText(), 'Existing contentA');
    assert.equal(await page.locator('.tiptap-editor-document-dirty').count(), 0);
    await editor.press('Control+z');
    assert.equal(await editor.innerText(), 'Existing content');
    await editor.press('Control+Shift+z');
    await editor.press('Control+Shift+z');
    assert.equal(await editor.innerText(), 'Existing contentAB');
  }

  for (const format of formats) {
    await page.goto(fixture + '?files&host=defer&late&echo=' + format);
    await editor.locator('p').click();
    await page.keyboard.press('End');
    await page.keyboard.type('A');
    await editor.press('Control+s');
    await waitForSave();
    await finishSave();
    await page.keyboard.type('B');
    await reflectSave(1);
    assert.equal(await editor.innerText(), 'Existing contentAB', format);
    await editor.press('Control+z');
    assert.equal(await editor.innerText(), 'Existing contentA');
  }

  await page.goto(fixture + '?files&host=defer&reverse&echo=json');
  await editor.locator('p').click();
  await page.keyboard.press('End');
  for (const [text, shortcut] of [['A', 'Control+s'], ['B', 'Control+Shift+s']]) {
    await page.keyboard.type(text);
    await editor.press(shortcut);
    await waitForSave();
    await finishSave();
  }
  await page.keyboard.type('C');
  for (const [action, count] of [['saveAs', 1], ['save', 2]]) {
    await page.evaluate(action => window.dispatchEvent(new Event('test-reflect-' + action)), action);
    await waitForEcho(count);
    assert.equal(await editor.innerText(), 'Existing contentABC');
  }
  await editor.press('Control+z');
  assert.equal(await editor.innerText(), 'Existing contentAB');

  // A key change explicitly restores the selected saved revision.
  await page.goto(fixture + '?files&host=ok&restore');
  await editor.locator('p').click();
  await page.keyboard.press('End');
  await page.keyboard.type('A');
  await page.keyboard.press('Control+s');
  await page.getByRole('status').filter({hasText: 'Saved'}).waitFor();
  await page.keyboard.type('B');
  assert.equal(await editor.innerText(), 'Existing contentAB');
  await page.getByRole('button', {name: 'Restore saved version'}).click();
  assert.equal(await editor.innerText(), 'Existing contentA');
  assert.equal(await page.locator('.tiptap-editor-document-dirty').count(), 0);
  assert.ok(await editor.evaluate(({editor}) => !editor.can().undo()));

  // The first result can arrive while Save as is still pending.
  await page.goto(fixture + '?files&host=defer&echo=json-reordered&late');
  await editor.locator('p').click();
  await page.keyboard.press('End');
  await page.keyboard.type('A');
  await page.keyboard.press('Control+s');
  await waitForSave();
  await page.keyboard.type('B');
  await finishSave();
  await page.keyboard.press('Control+Shift+s');
  await waitForSave();
  await page.keyboard.type('C');
  await reflectSave(1);
  assert.equal(await editor.innerText(), 'Existing contentABC');
  await finishSave();
  await reflectSave(2);
  assert.equal(await editor.innerText(), 'Existing contentABC');
  await editor.press('Control+z');
  assert.equal(await editor.innerText(), 'Existing contentAB');
  assert.equal(await page.locator('.tiptap-editor-document-dirty').count(), 0);

  // A saved HTML file includes a full document wrapper, unlike editor.getHTML().
  await page.goto(fixture + '?files&host=ok&echo=html&late');
  await editor.locator('p').click();
  await page.keyboard.press('Home');
  await page.keyboard.type('Z');
  await page.keyboard.press('Control+s');
  await page.getByRole('status').filter({hasText: 'Saved'}).waitFor();
  await reflectSave(1);
  assert.equal(await editor.evaluate(({editor}) => editor.state.selection.from), 2);
  await editor.press('Control+z');
  assert.equal(await editor.innerText(), 'Existing content');
}

export async function dialogFocus(page, fixture) {
  await page.goto(fixture + '?files');
  const editor = page.locator('.ProseMirror');
  const field = page.getByLabel('Markdown source', {exact: true});
  const dialog = page.getByRole('dialog');
  const typeInHostOnClose = async (name, close) => {
    await dialog.waitFor();
    // Switch to the host input as soon as the dialog disappears.
    await field.evaluate(input => {
      const modal = document.querySelector('.tiptap-editor-dialog');
      const observer = new MutationObserver(() => {
        if (modal.isConnected) return;
        observer.disconnect();
        input.focus();
      });
      observer.observe(modal.parentElement, {childList: true});
    });
    await close();
    await dialog.waitFor({state: 'detached'});
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.keyboard.type('host');
    assert.equal(await field.inputValue(), 'host', name + ' took focus back from the host');
    await field.fill('');
  };
  const cancel = () => page.keyboard.press('Escape');
  for (const name of ['Save as', 'Insert formula']) {
    const button = page.getByRole('button', {name, exact: true});
    await editor.locator('p').first().click();
    const before = await editor.evaluate(({editor}) => editor.getJSON());
    await button.click();
    await dialog.waitFor();
    await cancel();
    await editor.and(page.locator(':focus')).waitFor();
    await button.click();
    await typeInHostOnClose(name, cancel);
    assert.deepEqual(await editor.evaluate(({editor}) => editor.getJSON()), before);
  }
  await editor.press('a');
  await fileInput(page).setInputFiles(file);
  await typeInHostOnClose('Open', () => dialog.getByRole('button', {name: 'Discard and open'}).click());
  assert.equal(await editor.locator('h1').innerText(), 'Next');
  assert.equal(await editor.evaluate(({editor}) => editor.state.selection.from), 1);
}

export async function saveViewport(page, fixture, artifactDir) {
  for (const [bounded, host, width] of [[true, 'ok', 1280], [false, 'ok', 1280], [true, 'reject', 1280], [true, 'reject', 320]]) {
    await page.setViewportSize({width, height: 800});
    await page.goto(fixture + '?files&host=' + host);
    const editor = page.locator('.ProseMirror');
    await editor.evaluate((el, bounded) => {
      if (bounded) el.closest('.tiptap-editor-root').style.height = '400px';
      el.editor.commands.setContent(Array.from({length: 60}, (_, i) => '<p>초기 ' + i + ' 끝</p>').join(''));
    }, bounded);
    await editor.locator(':scope > p').nth(40).click();
    await page.keyboard.press('Home');
    await page.keyboard.press('Shift+ArrowRight');
    await page.keyboard.press('Shift+ArrowRight');
    await page.waitForFunction(() => {
      const {selection, doc} = document.querySelector('.ProseMirror').editor.state;
      return doc.textBetween(selection.from, selection.to) === '초기';
    });
    const position = () => editor.evaluate((el) => ({
      selection: el.editor.state.selection.toJSON(),
      text: getSelection().toString(),
      y: getSelection().getRangeAt(0).getBoundingClientRect().top,
      scroll: el.closest('.tiptap-editor-content-box').scrollTop,
      page: window.scrollY,
      focused: document.activeElement === el,
    }));
    const before = await position();
    assert.ok(before.focused && before.text === '초기' && (bounded ? before.scroll : before.page) > 0);
    await page.keyboard.press('Control+s');
    await page.locator('.tiptap-editor-document-notice').waitFor();
    assert.deepEqual(await position(), before);
    if (artifactDir && bounded) await page.screenshot({path: `${artifactDir}/save-position-${host}-${width}.png`});
    if (width === 320) {
      assert.ok(await page.locator('.tiptap-editor-toolbar').evaluate((el) => el.clientWidth >= 100));
      await page.getByRole('button', {name: 'Dismiss notification'}).click();
      await page.locator('.tiptap-editor-document-notice').waitFor({state: 'hidden'});
      assert.deepEqual(await position(), before);
      await page.locator('.tiptap-editor-document-dirty').waitFor();
    }
  }
}

export async function documentSizeLimits(page, fixture) {
  await page.goto(fixture + '?files');
  const editor = page.locator('.ProseMirror');
  const dirty = page.locator('.tiptap-editor-document-dirty');
  const alert = page.getByRole('alert');
  const MiB = 1024 ** 2;
  // Keep the parsed document small while exercising a real, padded UTF-8 file.
  const open = size => fileInput(page).evaluate((input, size) => {
    const json = '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Opened"}]}]}';
    const transfer = new DataTransfer();
    transfer.items.add(new File([json.padEnd(size)], 'large.json'));
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', {bubbles: true}));
  }, size);
  await open(64 * MiB);
  await editor.getByText('Opened', {exact: true}).waitFor();
  await editor.press('End');
  await page.keyboard.insertText('!');
  await open(64 * MiB + 1);
  await alert.filter({hasText: '64 MiB'}).waitFor();
  await page.getByRole('button', {name: 'Dismiss notification'}).click();
  assert.equal(await editor.innerText(), 'Opened!');
  await dirty.waitFor();

  // The save limit applies to encoded bytes, before choosing or writing a file.
  await editor.evaluate(({editor}, size) => {
    editor.getMarkdown = () => '가'.repeat(Math.ceil(size / 3));
    window.showSaveFilePicker = () => { window.pickerOpened = true; };
  }, 64 * MiB);
  await page.getByRole('button', {name: 'Save as', exact: true}).click();
  const dialog = page.getByRole('dialog', {name: 'Save as'});
  await dialog.getByLabel('Format').selectOption('markdown');
  await dialog.getByRole('button', {name: 'Choose save location'}).click();
  await alert.filter({hasText: '64 MiB'}).waitFor();
  assert.equal(await page.evaluate(() => Boolean(window.pickerOpened)), false);
  await dirty.waitFor();
  await editor.press('Control+z');
  assert.equal(await editor.innerText(), 'Opened');
  await dirty.waitFor({state: 'detached'});
  await page.getByRole('button', {name: 'Dismiss notification'}).click();

  await editor.evaluate(el => {
    const dataTransfer = new DataTransfer();
    const chunk = new Blob([new Uint8Array(16 * 1024 ** 2)]);
    dataTransfer.items.add(new File([chunk], 'first.md'));
    dataTransfer.items.add(new File([chunk, 'x'], 'second.md'));
    el.dispatchEvent(new DragEvent('drop', {bubbles: true, cancelable: true, dataTransfer}));
  });
  await alert.filter({hasText: '32 MiB'}).waitFor();
  assert.equal(await editor.innerText(), 'Opened');
}

export async function invalidFileKeepsHistory(page, fixture) {
  await page.goto(fixture + '?files');
  const editor = page.locator('.ProseMirror');
  await editor.press('End');
  await page.keyboard.insertText('!');
  for (const [name, buffer] of [['invalid.json', Buffer.from('{"type":"doc","content":[{"type":"unknown"}]}')],
    ['invalid.md', Buffer.from([255])], ['invalid.html', Buffer.from([255])]]) {
    await fileInput(page).setInputFiles({name, mimeType: 'application/octet-stream', buffer});
    await page.getByRole('alert').getByText('Could not open the file.').waitFor();
    assert.equal(await editor.innerText(), 'Existing content!');
    await editor.press('Control+z');
    assert.equal(await editor.innerText(), 'Existing content');
    await editor.press('Control+Shift+z');
    assert.equal(await editor.innerText(), 'Existing content!');
  }
}

export async function firstLinePlaceholder(page, fixture, artifactDir) {
  await page.goto(fixture + '?files');
  await page.getByText('New blank document').click();
  await page.addStyleTag({content: `
    .tiptap-editor-content .ProseMirror { padding: 32px }
    .tiptap-editor-content .ProseMirror > p { margin: 1.6rem 0; font-size: 1.05rem; line-height: 1.9 }
  `});
  const editor = page.locator('.ProseMirror');
  const first = editor.locator(':scope > :first-child');
  const hint = () => first.evaluate((el) => getComputedStyle(el, '::before').content);
  const session = await page.context().newCDPSession(page);
  for (const tag of ['p', 'h1', 'h6']) {
    await editor.evaluate(({editor}, tag) => {
      editor.commands.setContent('<' + tag + '></' + tag + '>');
      editor.commands.setTextSelection(1);
      editor.view.focus();
    }, tag);
    assert.equal(await hint(), '"Enter content."');
    assert.equal(await editor.evaluate(({editor}) => editor.getHTML().includes('Enter content.')), false);
    const {root} = await session.send('DOM.getDocument');
    const {nodeId} = await session.send('DOM.querySelector', {nodeId: root.nodeId, selector: '.ProseMirror > ' + tag});
    const {node} = await session.send('DOM.describeNode', {nodeId});
    const {backendNodeId} = node.pseudoElements.find((node) => node.pseudoType === 'before');
    const {model} = await session.send('DOM.getBoxModel', {backendNodeId});
    const caret = await editor.evaluate(({editor}) => editor.view.coordsAtPos(1));
    const offset = Math.abs((model.content[1] + model.content[5] - caret.top - caret.bottom) / 2);
    assert.ok(offset < 2, tag + ' placeholder offset: ' + offset);
    assert.ok(Math.abs(model.content[0] - caret.left) < 2);
    if (artifactDir) await editor.screenshot({path: artifactDir + '/placeholder-' + tag + '.png'});
    await page.keyboard.insertText('가');
    assert.equal(await hint(), 'none');
  }
  await session.detach();
  for (const html of ['<p></p><p>body</p>', '<p> </p>', '<blockquote><p></p></blockquote>']) {
    await editor.evaluate(({editor}, html) => editor.commands.setContent(html, {parseOptions: {preserveWhitespace: 'full'}}), html);
    assert.equal(await hint(), 'none', html);
  }
}

export async function readOnlyTail(page, fixture) {
  const image = '![Preview](data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7)';
  const table = '| A | B |\n| --- | --- |\n| 1 | 2 |';
  for (const [last, markdown] of [['image', image], ['table', table]]) {
    await page.goto(fixture + '?files');
    const editor = page.locator('.ProseMirror');
    const toggle = () => page.getByText('Toggle view only').click();
    const hint = editor.locator(':scope > p:last-child');
    const content = () => editor.evaluate((el) => el.editor.getJSON().content);
    const load = async () => {
      await page.getByLabel('Markdown source').fill('##### **View**\n\n' + markdown);
      await page.getByText('Load Markdown string').click();
      await editor.locator('h5 strong').waitFor();
    };
    const style = () => editor.locator('h5 strong').evaluate((el) => {
      const {fontSize, fontWeight, lineHeight, color} = getComputedStyle(el);
      return {fontSize, fontWeight, lineHeight, color};
    });
    await toggle();
    await load();
    const source = await content();
    assert.deepEqual(source.map(({type}) => type), ['heading', last]);
    assert.equal(await hint.count(), 0);
    const viewerStyle = await style();
    await toggle();
    assert.deepEqual(await style(), viewerStyle);
    await editor.locator('strong').click();
    await hint.waitFor();
    assert.equal(await page.locator('.tiptap-editor-document-dirty').count(), 0);
    assert.equal(await editor.evaluate(({editor}) => editor.can().undo()), false);
    assert.equal(await page.getByTestId('markdown-html').textContent(), '');
    await toggle();
    assert.equal(await hint.isVisible(), false);
    assert.deepEqual((await content()).slice(0, 2), source);
    await toggle();
    await hint.click();
    await page.keyboard.insertText('Caption');
    await page.locator('.tiptap-editor-document-dirty').waitFor();
    await page.keyboard.press('Control+z');
    await toggle();
    assert.equal(await hint.isVisible(), false, 'undo restores the typing paragraph');
    await toggle();
    await editor.press('Control+Shift+z');
    assert.equal(await hint.textContent(), 'Caption');
    await page.keyboard.press('Enter');
    const authored = await content();
    await toggle();
    assert.ok(await hint.isVisible());
    assert.deepEqual(await content(), authored);

    // A final empty paragraph in a supplied document belongs to its author.
    const supplied = [...source, {type: 'paragraph'}];
    await editor.evaluate(({editor}, content) => editor.commands.setContent({type: 'doc', content}), supplied);
    const original = await content();
    assert.ok(await hint.isVisible());
    await toggle();
    await toggle();
    assert.ok(await hint.isVisible());
    assert.deepEqual(await content(), original);
  }
}

export async function saveReadingTail(page, fixture) {
  const editor = page.locator('.ProseMirror');
  const image = '![Final](data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7)';
  const table = '| A | B |\n| --- | --- |\n| 1 | 2 |';
  for (const [type, markdown] of [['image', image], ['table', table]]) {
    for (const authored of [false, true]) {
      await page.goto(fixture + '?files&host=ok');
      await page.getByLabel('Markdown source').fill('Title\n\n' + markdown + (authored ? '\n\n' : ''));
      await page.getByText('Load Markdown string').click();
      await editor.getByText('Title').click();
      await page.keyboard.press('End');
      await page.keyboard.insertText(' added');
      await page.keyboard.press('Control+s');
      await page.waitForFunction(() => document.querySelector('[data-testid="document-host-save"]').textContent);
      const {data} = JSON.parse(await page.getByTestId('document-host-save').textContent());
      const types = ({content}) => content.map((node) => node.type);
      const expected = ['paragraph', type, ...(authored ? ['paragraph'] : [])];
      assert.deepEqual(types(data.json), expected);
      assert.deepEqual(JSON.parse(await page.getByTestId('markdown-json').textContent()), data.json);
      assert.equal((await page.getByTestId('markdown-html').textContent()).endsWith('<p></p>'), authored);
      const parsed = await editor.evaluate(async ({editor}, saved) => {
        const {parseDocumentFile} = await import('/src/components/TiptapEditor/documentFiles.ts');
        return ['markdown', 'html'].map((format) => parseDocumentFile(editor, format, saved[format]));
      }, data);
      for (const doc of parsed) assert.deepEqual(types(doc), expected);
      assert.equal(await editor.locator(':scope > p:last-child').isVisible(), true);
      await page.getByText('Save HTML and JSON').click();
      await page.reload();
      await page.getByText('Toggle view only').click();
      await page.getByLabel('Markdown source').fill(data.markdown);
      for (const action of ['Load Markdown string', 'Reopen HTML', 'Reopen JSON']) {
        await page.getByText(action, {exact: true}).click();
        await editor.getByText('Title added').waitFor();
        assert.deepEqual(types(await editor.evaluate(({editor}) => editor.getJSON())), expected, action);
      }
    }
  }
}
