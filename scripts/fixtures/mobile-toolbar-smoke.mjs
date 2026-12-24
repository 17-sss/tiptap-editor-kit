import assert from 'node:assert/strict';

async function assertInViewport(page, locator) {
  await locator.waitFor();
  const {width, height} = page.viewportSize();
  const box = await locator.boundingBox();
  assert.ok(box && box.x >= -1 && box.y >= -1 && box.x + box.width <= width + 1 && box.y + box.height <= height + 1, JSON.stringify(box));
  return box;
}

async function assertSheet(page, dialog) {
  const box = await assertInViewport(page, dialog);
  const {width, height} = page.viewportSize();
  assert.equal(box.width, width);
  assert.ok(Math.abs(box.y + box.height - height) <= 1, JSON.stringify(box));
}

async function assertSingleRow(toolbar, overflows) {
  const state = await toolbar.locator('.tiptap-editor-toolbar').evaluate((row) => {
    const buttons = [...row.querySelectorAll('button:not([hidden])')];
    const y = buttons[0].getBoundingClientRect().y;
    return {
      labels: buttons.map((button) => button.getAttribute('aria-label')),
      singleRow: buttons.every((button) => Math.abs(button.getBoundingClientRect().y - y) <= 1),
      scrollable: getComputedStyle(row).overflowX === 'auto',
      overflows: row.scrollWidth > row.clientWidth,
      pageFits: document.documentElement.scrollWidth <= innerWidth,
    };
  });
  assert.ok(state.singleRow && state.scrollable && state.pageFits, JSON.stringify(state));
  assert.equal(state.overflows, overflows);
  assert.ok(state.labels.indexOf('Insert formula') > 0);
  assert.equal(state.labels[state.labels.indexOf('Insert formula') - 1], 'Link');
  assert.equal(state.labels.includes('More tools'), false);
  return state.labels;
}

async function selectText(locator, end = false) {
  await locator.evaluate((element, end) => {
    const {editor} = element.closest('.ProseMirror');
    const from = editor.view.posAtDOM(element, 0);
    const to = editor.view.posAtDOM(element, element.childNodes.length);
    editor.commands.setTextSelection(end ? to : {from, to});
    editor.view.focus();
  }, end);
}

async function checkHeadingMenu(page, toolbar) {
  const editor = page.locator('.ProseMirror');
  const heading = toolbar.getByRole('button', {name: 'Heading', exact: true});
  const menu = page.getByRole('menu');
  await selectText(editor.getByText('Initial paragraph', {exact: true}));
  for (const level of [5, 6]) {
    await heading.click();
    const item = menu.getByRole('menuitem', {name: `Heading ${level}`});
    assert.equal(await item.count(), 1);
    await item.click();
    await editor.getByRole('heading', {level, name: 'Initial paragraph'}).waitFor();
    assert.equal(await heading.getAttribute('data-active'), 'true');
    await heading.click();
    await item.waitFor();
    assert.equal(await item.getAttribute('aria-current'), 'true');
    await page.keyboard.press('Escape');
    await menu.waitFor({state: 'hidden'});
  }
  await heading.click();
  await menu.getByRole('menuitem', {name: 'Paragraph'}).click();
  await editor.locator('p').filter({hasText: /^Initial paragraph$/}).waitFor();
}

async function checkScrollButtons(page, toolbar, artifactDir) {
  const left = toolbar.getByRole('button', {name: 'Scroll toolbar left'});
  const right = toolbar.getByRole('button', {name: 'Scroll toolbar right'});
  await right.waitFor();
  const row = toolbar.locator('.tiptap-editor-toolbar');
  await row.evaluate((el) => { el.scrollLeft = 0; });
  await left.and(toolbar.locator('button:disabled')).waitFor();
  const paragraph = page.locator('.ProseMirror p').filter({hasText: /^Initial paragraph$/});
  await paragraph.click({position: {x: 2, y: 10}});
  const {x, y, end} = await paragraph.evaluate((el) => {
    const range = document.createRange();
    range.setStart(el.firstChild, 0);
    range.setEnd(el.firstChild, 7);
    const rect = range.getBoundingClientRect();
    return {x: rect.left + 1, y: rect.y + rect.height / 2, end: rect.right};
  });
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(end, y, {steps: 10});
  await page.mouse.up();
  const selection = () => page.evaluate(() => [getSelection()?.toString(), document.activeElement.classList.contains('ProseMirror')]);
  assert.deepEqual(await selection(), ['Initial', true]);
  for (const button of [right, left]) {
    for (let i = 0; i < 12; i++) {
      await button.click();
      assert.deepEqual(await selection(), ['Initial', true]);
      const atEdge = await row.evaluate((el, right) =>
        right ? el.scrollLeft + el.clientWidth >= el.scrollWidth - 1 : el.scrollLeft === 0, button === right);
      if (atEdge) break;
    }
    await button.and(toolbar.locator('button:disabled')).waitFor();
    assert.ok(await (button === right ? left : right).isEnabled());
    if (button === right && artifactDir) await page.screenshot({path: `${artifactDir}/toolbar-selection-320.png`});
  }
  assert.equal(await row.evaluate((el) => el.scrollLeft), 0);
}

export async function smokeMobileToolbar(browser, url, artifactDir) {
  const page = await browser.newPage({viewport: {width: 320, height: 720}, isMobile: true, hasTouch: true});
  try {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], {origin: new URL(url).origin});
    await page.goto(url);
    await page.getByTestId('locale-toggle').tap();
    const toolbar = page.getByRole('toolbar', {name: 'Text editing tools'});
    const editor = page.locator('.ProseMirror');
    const paragraph = editor.locator('p').filter({hasText: /^Initial paragraph$/}).first();
    await paragraph.waitFor();

    const link = toolbar.getByRole('button', {name: 'Link', exact: true});
    const formula = toolbar.getByRole('button', {name: 'Insert formula'});
    await assertSingleRow(toolbar, true);
    await toolbar.getByRole('button', {name: 'Scroll toolbar right'}).tap();
    await toolbar.getByRole('button', {name: 'Scroll toolbar left'}).tap();
    if (artifactDir) await page.screenshot({path: `${artifactDir}/mobile-toolbar-320.png`});

    const code = editor.locator('pre[data-language="python"]');
    const copy = code.getByRole('button', {name: 'Copy code', exact: true});
    const copyBounds = await copy.boundingBox();
    assert.ok(copyBounds && copyBounds.width >= 36 && copyBounds.height >= 36);
    await copy.tap();
    await code.getByRole('status').filter({hasText: /^Copied$/}).waitFor();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), await code.locator('code').textContent());

    await selectText(paragraph);
    await link.tap();
    const linkPopover = page.locator('.tiptap-editor-popover-content');
    await assertInViewport(page, linkPopover);
    const linkInput = linkPopover.getByRole('textbox', {name: 'Link URL'});
    await assertInViewport(page, linkInput);
    await linkInput.fill('/mobile');
    await linkPopover.getByRole('button', {name: 'Apply', exact: true}).tap();
    await editor.getByRole('link', {name: 'Initial paragraph'}).waitFor();
    await linkPopover.waitFor({state: 'hidden'});

    for (const [name, tag] of [['Superscript', 'sup'], ['Subscript', 'sub'], ['Strikethrough', 's'], ['Inline code', 'code']]) {
      await selectText(paragraph);
      await toolbar.getByRole('button', {name, exact: true}).tap();
      const marked = editor.locator(`p ${tag}`).filter({hasText: 'Initial paragraph'}).first();
      await marked.waitFor();
      await selectText(paragraph);
      await toolbar.getByRole('button', {name, exact: true, pressed: true}).tap();
      await marked.waitFor({state: 'hidden'});
    }
    await selectText(paragraph);
    await toolbar.getByRole('button', {name: 'Align center', exact: true}).tap();
    await editor.locator('p[style*="text-align: center"]').getByText('Initial paragraph').waitFor();
    await toolbar.getByRole('button', {name: 'Align center', exact: true, pressed: true}).waitFor();
    await toolbar.getByRole('button', {name: 'Blockquote', exact: true}).tap();
    await editor.locator('blockquote').getByText('Initial paragraph').waitFor();
    await page.keyboard.press('ControlOrMeta+z');
    await selectText(paragraph, true);
    await toolbar.getByRole('button', {name: 'Horizontal rule', exact: true}).tap();
    await editor.locator('hr').waitFor();
    await paragraph.waitFor();

    await selectText(editor.getByRole('heading', {name: 'Editor smoke'}), true);
    await formula.tap();
    const formulaDialog = page.getByRole('dialog', {name: 'Insert formula'});
    await assertSheet(page, formulaDialog);
    assert.equal(await page.getByRole('menu').count(), 0);
    const latex = formulaDialog.getByRole('textbox', {name: 'LaTeX formula'});
    await latex.fill('\\frac{1}{2}');
    await formulaDialog.locator('math mfrac').waitFor();
    if (artifactDir) await page.screenshot({path: `${artifactDir}/mobile-formula-sheet-320.png`});
    await page.setViewportSize({width: 320, height: 280});
    await assertSheet(page, formulaDialog);
    await formulaDialog.getByRole('button', {name: 'Apply'}).tap();
    await formulaDialog.waitFor({state: 'hidden'});
    const newFormula = editor.locator('[data-latex="\\\\frac{1}{2}"]').first();
    await newFormula.locator('math mfrac').waitFor();
    await page.setViewportSize({width: 320, height: 720});
    await newFormula.tap();
    const editFormula = page.getByRole('dialog', {name: 'Edit formula'});
    await assertSheet(page, editFormula);
    await editFormula.getByRole('button', {name: 'Cancel'}).tap();

    const menu = page.getByRole('menu');
    const dropdown = (name) => toolbar.getByRole('button', {name, exact: true}).and(toolbar.locator('button[aria-haspopup="menu"]'));
    for (const name of ['Heading', 'List', 'Code block', 'Table']) {
      await dropdown(name).tap();
      await assertInViewport(page, menu);
      await page.keyboard.press('Escape');
      await menu.waitFor({state: 'hidden'});
    }
    const codeBlock = toolbar.getByRole('button', {name: 'Code block', exact: true});
    await selectText(paragraph, true);
    await dropdown('Code block').tap();
    await menu.getByRole('menuitem', {name: 'TypeScript', exact: true}).tap();
    const typescript = editor.locator('pre code.language-typescript').filter({hasText: 'Initial paragraph'});
    await typescript.waitFor();
    await codeBlock.and(toolbar.locator('button[aria-pressed]')).tap();
    await typescript.waitFor({state: 'hidden'});
    await editor.getByRole('button', {name: 'Code language'}).tap();
    await assertInViewport(page, menu);
    await menu.getByRole('menuitem', {name: 'JavaScript', exact: true}).tap();
    await editor.locator('pre code.language-javascript').waitFor();
    const callout = editor.locator('.tiptap-editor-callout-node').filter({hasText: 'Callout smoke'});
    await callout.tap();
    await toolbar.getByRole('button', {name: 'Callout', exact: true}).tap();
    const calloutPanel = page.locator('.tiptap-editor-callout-control-panel');
    await assertInViewport(page, calloutPanel);
    await calloutPanel.getByRole('combobox', {name: 'Callout border width'}).selectOption('4px');
    await page.keyboard.press('Escape');
    await calloutPanel.waitFor({state: 'hidden'});
    await selectText(paragraph, true);
    await toolbar.getByRole('button', {name: 'Table', exact: true}).and(toolbar.locator('button[aria-pressed]')).tap();
    await editor.getByRole('table').nth(1).waitFor();

    const documentControls = toolbar.getByRole('group', {name: 'Document'});
    await documentControls.getByRole('button', {name: 'Save', exact: true}).tap();
    const save = page.getByRole('dialog', {name: 'Save', exact: true});
    await assertSheet(page, save);
    await save.getByLabel('File name').fill('mobile document');
    await save.getByRole('button', {name: 'Cancel'}).tap();
    await documentControls.getByRole('button', {name: 'Save as', exact: true}).tap();
    const saveAs = page.getByRole('dialog', {name: 'Save as'});
    await assertSheet(page, saveAs);
    if (artifactDir) await page.screenshot({path: `${artifactDir}/mobile-save-as-320.png`});
    await saveAs.getByRole('button', {name: 'Cancel'}).tap();

    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), documentControls.getByRole('button', {name: 'Open'}).tap()]);
    await chooser.setFiles({name: 'mobile.md', mimeType: 'text/markdown', buffer: Buffer.from('# Opened on mobile')});
    const discard = page.getByRole('dialog', {name: 'Open', exact: true});
    assert.ok((await assertInViewport(page, discard)).width < 320);
    await discard.getByRole('button', {name: 'Discard and open'}).tap();
    await editor.getByRole('heading', {name: 'Opened on mobile'}).waitFor();
  } finally {
    await page.close();
  }

  const desktop = await browser.newPage({viewport: {width: 1280, height: 900}});
  try {
    await desktop.goto(url);
    await desktop.getByTestId('locale-toggle').click();
    const toolbar = desktop.getByRole('toolbar', {name: 'Text editing tools'});
    const marks = toolbar.getByRole('group', {name: 'Text formatting'});
    const formula = marks.getByRole('button', {name: 'Insert formula'});
    await formula.waitFor();
    const desktopLabels = await assertSingleRow(toolbar, false);
    const scrollButtons = toolbar.getByRole('button', {name: /^Scroll toolbar/});
    assert.equal(await scrollButtons.count(), 0);
    await checkHeadingMenu(desktop, toolbar);
    await toolbar.getByRole('group', {name: 'Script'}).getByRole('button', {name: 'Subscript'}).waitFor();
    await toolbar.getByRole('group', {name: 'Insert'}).getByRole('button', {name: 'Horizontal rule'}).waitFor();
    await formula.click();
    const dialog = desktop.getByRole('dialog', {name: 'Insert formula'});
    const box = await assertInViewport(desktop, dialog);
    assert.ok(box.width < 600 && Math.abs(box.x + box.width / 2 - 640) <= 1);
    if (artifactDir) await desktop.screenshot({path: `${artifactDir}/desktop-formula-1280.png`});
    await dialog.getByRole('button', {name: 'Cancel'}).click();

    const root = desktop.locator('.tiptap-editor-root');
    const setHostWidth = (width) => root.evaluate((editorRoot, width) => {
      editorRoot.parentElement.style.maxWidth = width;
    }, width);

    await setHostWidth('320px');
    assert.equal(await desktop.evaluate(() => innerWidth), 1280);
    assert.deepEqual(await assertSingleRow(toolbar, true), desktopLabels);
    await checkScrollButtons(desktop, toolbar, artifactDir);

    await setHostWidth('');
    await scrollButtons.first().waitFor({state: 'detached'});
    assert.deepEqual(await assertSingleRow(toolbar, false), desktopLabels);
    await desktop.setViewportSize({width: 356, height: 893});
    assert.deepEqual(await assertSingleRow(toolbar, true), desktopLabels);
    const row = toolbar.locator('.tiptap-editor-toolbar');
    await row.hover();
    await desktop.mouse.wheel(1400, 0);
    await desktop.waitForFunction(() => {
      const strip = document.querySelector('.tiptap-editor-toolbar');
      return strip.scrollLeft > 0 && strip.scrollLeft + strip.clientWidth >= strip.scrollWidth - 1;
    });
    const rule = toolbar.getByRole('button', {name: 'Horizontal rule', exact: true});
    await assertInViewport(desktop, rule);
    await rule.click();
    await desktop.locator('.ProseMirror hr').waitFor();

    await desktop.setViewportSize({width: 1280, height: 900});
    assert.deepEqual(await assertSingleRow(toolbar, false), desktopLabels);

    await desktop.goto(new URL('editor-lifecycle.html?external&levels', url).href);
    await desktop.getByRole('button', {name: '제목', exact: true}).click();
    await desktop.getByRole('menu').waitFor();
    assert.deepEqual(await desktop.getByRole('menuitem').allTextContents(), ['문단', '제목 2', '제목 4']);
  } finally {
    await desktop.close();
  }
}
