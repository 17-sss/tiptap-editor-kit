import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

async function downloadDocument(page, format) {
  await page.getByRole('button', {name: 'Save as', exact: true}).click();
  const dialog = page.getByRole('dialog', {name: 'Save as'});
  await dialog.getByLabel('Format').selectOption(format);
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    dialog.getByRole('button', {name: 'Download', exact: true}).click(),
  ]);
  return {
    name: file.suggestedFilename(),
    buffer: await readFile(await file.path()),
    mimeType: 'application/octet-stream',
  };
}

async function openFile(page, file) {
  await page.reload();
  const open = page.getByRole('button', {name: 'Open', exact: true});
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), open.click()]);
  await chooser.setFiles(file);
}

async function standalone(page, file, check) {
  const viewer = await page.context().browser().newPage({viewport: page.viewportSize(), offline: true});
  try {
    viewer.setDefaultTimeout(5000);
    await viewer.setContent(file.buffer.toString());
    assert.equal(await viewer.locator('script, link[rel=stylesheet], [contenteditable], button').count(), 0);
    await check(viewer, viewer.locator('[data-tiptap-document]'));
  } finally {
    await viewer.close();
  }
}

export async function smokeDetails(browser, baseUrl, artifactDir) {
  const fixture = new URL('markdown-editor.html', baseUrl).href;
  const context = await browser.newContext({viewport: {width: 1280, height: 900}});
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], {origin: new URL(fixture).origin});
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  await page.addInitScript(() => {
    window.showSaveFilePicker = undefined;
  });

  try {
    await page.goto(fixture + '?files');
    const editor = page.locator('.ProseMirror');
    const toolbar = page.getByRole('toolbar', {name: 'Text editing tools'});

    // 1. Create a collapsible block from the toolbar and exercise keyboard editing + Undo/Redo.
    await page.getByRole('button', {name: 'New blank document'}).click();
    await editor.click();
    await toolbar.getByRole('button', {name: 'Collapsible block', exact: true}).click();

    const firstDetails = editor.locator('details').first();
    await firstDetails.waitFor();
    assert.equal(await firstDetails.evaluate((el) => el.open), true, 'editable details must stay open');

    await page.keyboard.type('Summary split here');
    // Move before "split here" and press Enter to move trailing summary text into the first body paragraph.
    await editor.evaluate(({editor}) => {
      let splitPos = 0;
      editor.state.doc.descendants((node, pos) => {
        if (node.type.name === 'detailsSummary') {
          splitPos = pos + 1 + 'Summary '.length;
        }
      });
      editor.commands.setTextSelection(splitPos);
    });
    await page.keyboard.press('Enter');
    assert.equal((await firstDetails.locator('> summary').textContent())?.trim(), 'Summary');
    assert.equal(await firstDetails.locator('> p').first().textContent(), 'split here');

    // Undo the Enter split and redo it.
    await page.keyboard.press('ControlOrMeta+z');
    assert.equal(await firstDetails.locator('> summary').textContent(), 'Summary split here');
    await page.keyboard.press('ControlOrMeta+Shift+z');
    assert.equal((await firstDetails.locator('> summary').textContent())?.trim(), 'Summary');
    assert.equal(await firstDetails.locator('> p').first().textContent(), 'split here');

    // Clicking the summary while editing must not collapse the block.
    await firstDetails.locator('> summary').click();
    assert.equal(await firstDetails.evaluate((el) => el.open), true, 'clicking summary while editing must not collapse');

    // Toggle default open state via the control bar and verify Undo/Redo restores the attribute.
    const openToggle = editor.locator('.tiptap-editor-details-open-toggle').first();
    assert.equal(await openToggle.getAttribute('aria-pressed'), 'false');
    assert.equal(await openToggle.textContent(), 'Collapsed by default');
    await openToggle.click();
    assert.equal(await openToggle.getAttribute('aria-pressed'), 'true');
    assert.equal(await openToggle.textContent(), 'Open by default');
    assert.equal(await editor.evaluate(({editor}) => editor.state.doc.firstChild?.attrs.open), true);

    await page.keyboard.press('ControlOrMeta+z');
    assert.equal(await openToggle.getAttribute('aria-pressed'), 'false');
    assert.equal(await editor.evaluate(({editor}) => editor.state.doc.firstChild?.attrs.open), false);

    await page.keyboard.press('ControlOrMeta+Shift+z');
    assert.equal(await openToggle.getAttribute('aria-pressed'), 'true');

    // Press Enter twice inside body to exit details cleanly.
    await firstDetails.locator('> p').first().click();
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Outside paragraph');
    assert.equal(await editor.locator('> p', {hasText: 'Outside paragraph'}).count(), 1);

    // Backspace at the start of summary unwraps the details block; Undo restores it.
    await editor.evaluate(({editor}) => {
      editor.commands.setTextSelection(2);
    });
    await page.keyboard.press('Backspace');
    assert.equal(await editor.locator('details').count(), 0, 'Backspace at summary start should unwrap details');
    await page.keyboard.press('ControlOrMeta+z');
    assert.equal(await editor.locator('details').count(), 1, 'Undo should restore the unwrapped details block');
    assert.equal(await editor.evaluate(({editor}) => editor.state.doc.firstChild?.attrs.open), true);

    // 2. Load a rich nested document with formatted summaries, nested details, code blocks containing literal </details>,
    //    and both open=true and open=false disclosures.
    const richHtml = [
      '<details open>',
      '<summary><strong>Open</strong> <em>section</em> with <code>inline()</code> and <a href="/guide">guide</a></summary>',
      '<p>Lead paragraph inside open disclosure.</p>',
      '<ul><li><p>First nested item</p></li><li><p>Second nested item</p></li></ul>',
      '<pre><code class="language-html">&lt;details&gt;\n  &lt;summary&gt;Literal&lt;/summary&gt;\n&lt;/details&gt;</code></pre>',
      '<details>',
      '<summary>Nested <strong>collapsed</strong> child</summary>',
      '<p>Inner nested body with literal &lt;/details&gt; text.</p>',
      '<callout><p>Callout inside nested details</p></callout>',
      '</details>',
      '</details>',
      '<details>',
      '<summary>Closed by default with <span style="color: #1a56db">accent</span></summary>',
      '<p>Hidden answer paragraph.</p>',
      '<p></p>',
      '<p>Second paragraph after blank line.</p>',
      '</details>',
      '<p>Trailing document paragraph.</p>',
    ].join('');

    await editor.evaluate(({editor}, html) => {
      editor.commands.setContent(html);
    }, richHtml);
    await editor.getByText('Trailing document paragraph.', {exact: true}).waitFor();

    const original = await editor.evaluate(({editor}) => editor.getJSON());
    assert.equal(original.content[0].type, 'details');
    assert.equal(original.content[0].attrs.open, true);
    assert.equal(original.content[1].type, 'details');
    assert.equal(original.content[1].attrs.open, false);

    // While editable, ALL disclosures stay open so hidden answers are editable.
    const editableOpenStates = await editor.locator('details').evaluateAll((nodes) => nodes.map((node) => node.open));
    assert.deepEqual(editableOpenStates, [true, true, true], 'all disclosures should be open while editing');

    if (artifactDir) {
      await page.locator('.tiptap-editor-root').screenshot({path: artifactDir + '/details-edit-dark.png'});
    }

    // 3. Switch to view-only: stored open states must be honored and native toggling (mouse + keyboard) must work.
    const viewOnlyToggle = page.getByRole('button', {name: 'Toggle view only'});
    await viewOnlyToggle.click();
    await editor.locator('.tiptap-editor-details-controls').first().waitFor({state: 'hidden'});

    const readOnlyStates = await editor.locator('details').evaluateAll((nodes) => nodes.map((node) => node.open));
    assert.deepEqual(readOnlyStates, [true, false, false], 'view-only mode must honor stored open attributes');

    // Toggle the closed top-level disclosure with mouse click.
    const closedDetails = editor.locator('details').nth(2);
    await closedDetails.locator('> summary').click();
    assert.equal(await closedDetails.evaluate((el) => el.open), true, 'view-only summary click should open disclosure');
    assert.equal(await closedDetails.getByText('Hidden answer paragraph.').isVisible(), true);

    // Toggle back with keyboard Enter on summary.
    await closedDetails.locator('> summary').focus();
    await page.keyboard.press('Enter');
    assert.equal(await closedDetails.evaluate((el) => el.open), false, 'view-only Enter on summary should close disclosure');

    if (artifactDir) {
      await page.locator('.tiptap-editor-root').screenshot({path: artifactDir + '/details-viewonly-dark.png'});
    }

    // Return to editable mode: all disclosures reopen without mutating stored attrs.open.
    await viewOnlyToggle.click();
    await editor.locator('.tiptap-editor-details-controls').first().waitFor({state: 'visible'});
    assert.deepEqual(await editor.evaluate(({editor}) => editor.getJSON()), original);
    assert.deepEqual(
      await editor.locator('details').evaluateAll((nodes) => nodes.map((node) => node.open)),
      [true, true, true],
    );

    // Light theme visual check and narrow viewport check.
    await page.getByTitle('Switch to light theme').click();
    await page.locator('.tiptap-editor-root[data-theme="light"]').waitFor();
    if (artifactDir) {
      await page.locator('.tiptap-editor-root').screenshot({path: artifactDir + '/details-edit-light.png'});
    }
    await page.setViewportSize({width: 390, height: 844});
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    if (artifactDir) {
      await page.locator('.tiptap-editor-root').screenshot({path: artifactDir + '/details-mobile-light.png'});
    }
    await page.setViewportSize({width: 1280, height: 900});

    // 4. Save and reopen in JSON, HTML, and Markdown formats, and verify standalone exported HTML toggling.
    for (const format of ['json', 'html', 'markdown']) {
      const saved = await downloadDocument(page, format);

      if (format === 'markdown') {
        const md = saved.buffer.toString();
        assert.match(md, /<details open>/);
        assert.match(md, /<details>\n<summary>Closed by default/);
      }

      if (format === 'html') {
        await standalone(page, saved, async (viewer, root) => {
          const states = await root.locator('details').evaluateAll((nodes) => nodes.map((node) => node.open));
          assert.deepEqual(states, [true, false, false], 'exported HTML must preserve initial open states');
          const exportedClosed = root.locator('details').nth(2);
          await exportedClosed.locator('> summary').click();
          assert.equal(await exportedClosed.evaluate((el) => el.open), true, 'exported HTML details must toggle open');
          await exportedClosed.locator('> summary').click();
          assert.equal(await exportedClosed.evaluate((el) => el.open), false, 'exported HTML details must toggle closed');
          if (artifactDir) {
            await viewer.screenshot({path: artifactDir + '/details-exported-html.png', fullPage: true});
          }
          await viewer.setViewportSize({width: 360, height: 780});
          assert.equal(await viewer.evaluate(() => document.documentElement.scrollWidth), 360);
        });
      }

      await openFile(page, saved);
      await editor.getByText('Trailing document paragraph.', {exact: true}).waitFor();
      assert.deepEqual(
        await editor.evaluate(({editor}) => editor.getJSON()),
        original,
        `${format} round-trip altered details document`,
      );
    }

    // Also verify Markdown clipboard paste preserves details.
    const savedMd = await downloadDocument(page, 'markdown');
    const mdText = savedMd.buffer.toString();
    const field = page.getByRole('textbox', {name: 'Markdown source'});
    await field.fill(mdText);
    await field.press('ControlOrMeta+a');
    await field.press('ControlOrMeta+c');
    await page.getByRole('button', {name: 'New blank document'}).click();
    await editor.focus();
    await page.keyboard.press('ControlOrMeta+v');
    await editor.getByText('Trailing document paragraph.', {exact: true}).waitFor();
    assert.deepEqual(await editor.evaluate(({editor}) => editor.getJSON()), original, 'clipboard paste altered details');
  } finally {
    await context.close();
  }
}
