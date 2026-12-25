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

    // 1. Create a collapsible block from the toolbar, verify can().toggleDetails() has no side effects,
    //    toggle off via toolbar button without transaction mismatch, then recreate and exercise keyboard + Undo/Redo.
    await page.getByRole('button', {name: 'New blank document'}).click();
    await editor.click();
    const detailsButton = toolbar.getByRole('button', {name: 'Collapsible block', exact: true});
    await detailsButton.click();

    const firstDetails = editor.locator('details').first();
    await firstDetails.waitFor();
    assert.equal(await firstDetails.evaluate((el) => el.open), true, 'editable details must stay open');

    // Calling can().toggleDetails() must not mutate the document.
    const canCheck = await editor.evaluate(({editor: instance}) => {
      const before = JSON.stringify(instance.getJSON());
      const canToggle = instance.can().toggleDetails();
      const after = JSON.stringify(instance.getJSON());
      return {canToggle, unchanged: before === after};
    });
    assert.equal(canCheck.canToggle, true);
    assert.equal(canCheck.unchanged, true, 'can().toggleDetails() must not mutate the document');

    // Unwrap via the same toolbar button (previously threw RangeError: Applying a mismatched transaction).
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    await detailsButton.click();
    assert.equal(await editor.locator('details').count(), 0, 'clicking toolbar button inside details must unwrap');
    assert.deepEqual(pageErrors, [], 'toolbar unwrap must not throw transaction errors');

    // Recreate for keyboard and Undo/Redo checks.
    await detailsButton.click();
    await firstDetails.waitFor();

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

    // Preserve textAlign on an empty paragraph when wrapping, and preserve multiple blank body paragraphs when unwrapping.
    await editor.evaluate(({editor: instance}) => {
      instance.commands.setContent('<p style="text-align: center"></p>');
      instance.commands.setTextSelection(1);
      instance.commands.setDetails();
    });
    const alignedWrapped = await editor.evaluate(({editor: instance}) => instance.getJSON());
    assert.equal(alignedWrapped.content[0].type, 'details');
    assert.equal(
      alignedWrapped.content[0].content[1].attrs?.textAlign,
      'center',
      'wrapping an aligned empty paragraph must preserve textAlign',
    );

    await editor.evaluate(({editor: instance}) => {
      instance.commands.setContent('<details><summary>Keep blanks</summary><p></p><p></p></details>');
      instance.commands.setTextSelection(2);
      instance.commands.unsetDetails();
    });
    const unwrappedBlanks = await editor.evaluate(({editor: instance}) => instance.getJSON());
    const paragraphNodes = unwrappedBlanks.content.filter((node) => node.type === 'paragraph');
    assert.ok(
      paragraphNodes.length >= 3 &&
        paragraphNodes[0].content?.[0]?.text === 'Keep blanks' &&
        !paragraphNodes[1].content &&
        !paragraphNodes[2].content,
      'unwrapping details must keep multiple blank body paragraphs: ' + JSON.stringify(unwrappedBlanks),
    );

    // 2. Load a rich nested document with formatted summaries (including inline code `</summary>`),
    //    nested details, code blocks inside blockquotes containing literal `</details>`,
    //    and both open=true and open=false disclosures.
    const richHtml = [
      '<details open>',
      '<summary><strong>Open</strong> <em>section</em> with <code>inline()</code>, <code>&lt;/summary&gt;</code>, and <a href="/guide">guide</a></summary>',
      '<p>Lead paragraph inside open disclosure.</p>',
      '<ul><li><p>First nested item</p></li><li><p>Second nested item</p></li></ul>',
      '<pre><code class="language-html">&lt;details&gt;\n  &lt;summary&gt;Literal&lt;/summary&gt;\n&lt;/details&gt;</code></pre>',
      '<blockquote><pre><code class="language-html">&lt;/details&gt;</code></pre></blockquote>',
      '<details>',
      '<summary>Nested <strong>collapsed</strong> child with <code>&lt;/details&gt;</code> and literal `</summary>',
      '<p>Inner nested body with literal &lt;/details&gt; text.</p>',
      '<p><code>word</code></p>',
      '<callout><p>Callout inside nested details</p></callout>',
      '</details>',
      '<p>After nested details.</p>',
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

    // Also verify indented code blocks (direct, after heading, inside new blockquote after paragraph)
    // and single-column Markdown tables without pipes on line 1.
    const edgeParseCheck = await page.evaluate(async () => {
      const {markdownToDocument} = await import('/src/components/TiptapEditor/index.ts');
      const directMd = '<details>\n<summary>Outer</summary>\n\n    </details>\n\nAfter\n\n</details>';
      const afterHeadingMd = '<details>\n<summary>Outer</summary>\n\n# Heading\n    </details>\n\nAfter\n\n</details>';
      const afterSetextMd = '<details>\n<summary>Outer</summary>\n\nTitle\n===\n    </details>\n\nAfter\n\n</details>';
      const afterSetextDashMd = '<details>\n<summary>Outer</summary>\n\nTitle\n - \n    </details>\n\nAfter\n\n</details>';
      const afterInlineHtmlSetextMd = '<details>\n<summary>Outer</summary>\n\n<em>Title</em>\n===\n    </details>\n\nAfter\n\n</details>';
      const afterBreakMd = '<details>\n<summary>Outer</summary>\n\n  - - -\n    </details>\n\nAfter\n\n</details>';
      const listFirstLineCodeMd = '<details>\n<summary>Outer</summary>\n\n-     </details>\n\nAfter\n\n</details>';
      const listAfterHeadingMd = '<details>\n<summary>Outer</summary>\n\n- # Heading\n      </details>\n\nAfter\n\n</details>';
      const orderedSetextMd = '<details>\n<summary>Outer</summary>\n\n10. Title\n    ===\n        </details>\n\nAfter\n\n</details>';
      const nestedListHeadingMd = '<details>\n<summary>Outer</summary>\n\n- - # Heading\n        </details>\n\nAfter\n\n</details>';
      const listQuoteFenceMd = '<details>\n<summary>Outer</summary>\n\n- > ~~~\n  > </details>\n  > ~~~\n\nAfter\n\n</details>';
      const quoteListFenceMd =
        '<details>\n<summary>Outer</summary>\n\n> 10. ~~~\n>     x\n>     ~~~\n>\n> ~~~\n> </details>\n> ~~~\n\nAfter\n\n</details>';
      const fenceWithQuoteMarkerMd = '<details>\n<summary>Outer</summary>\n\n```markdown\n> ```\n</details>\n```\n\nAfter\n\n</details>';
      const quotedAfterParaMd = '<details>\n<summary>Outer</summary>\n\nLead\n>     </details>\n\nAfter\n\n</details>';
      const singleColTableMd = 'Name\n|---|\n| `a|b` |';
      const directDoc = markdownToDocument(directMd).toJSON();
      const afterHeadingDoc = markdownToDocument(afterHeadingMd).toJSON();
      const afterSetextDoc = markdownToDocument(afterSetextMd).toJSON();
      const afterSetextDashDoc = markdownToDocument(afterSetextDashMd).toJSON();
      const afterInlineHtmlSetextDoc = markdownToDocument(afterInlineHtmlSetextMd).toJSON();
      const afterBreakDoc = markdownToDocument(afterBreakMd).toJSON();
      const listFirstLineCodeDoc = markdownToDocument(listFirstLineCodeMd).toJSON();
      const listAfterHeadingDoc = markdownToDocument(listAfterHeadingMd).toJSON();
      const orderedSetextDoc = markdownToDocument(orderedSetextMd).toJSON();
      const nestedListHeadingDoc = markdownToDocument(nestedListHeadingMd).toJSON();
      const listQuoteFenceDoc = markdownToDocument(listQuoteFenceMd).toJSON();
      const quoteListFenceDoc = markdownToDocument(quoteListFenceMd).toJSON();
      const fenceWithQuoteMarkerDoc = markdownToDocument(fenceWithQuoteMarkerMd).toJSON();
      const quotedDoc = markdownToDocument(quotedAfterParaMd).toJSON();
      const tableDoc = markdownToDocument(singleColTableMd).toJSON();
      const u2028Start = performance.now();
      const u2028Md = `<details>\n<summary>Perf</summary>\n\n- ${' '.repeat(32000)}\u2028text\n\n</details>`;
      const u2028Doc = markdownToDocument(u2028Md).toJSON();
      const u2028ElapsedMs = performance.now() - u2028Start;
      const repeatedListStart = performance.now();
      const repeatedListMd = `<details>\n<summary>Perf</summary>\n\n<div>\n${'- '.repeat(16000)}x\n</div>\n\n</details>`;
      const repeatedListDoc = markdownToDocument(repeatedListMd).toJSON();
      const repeatedListElapsedMs = performance.now() - repeatedListStart;
      return {
        directTopCount: directDoc.content.length,
        directChildTypes: directDoc.content[0]?.content?.map((n) => n.type) ?? [],
        afterHeadingTopCount: afterHeadingDoc.content.length,
        afterHeadingChildTypes: afterHeadingDoc.content[0]?.content?.map((n) => n.type) ?? [],
        afterSetextTopCount: afterSetextDoc.content.length,
        afterSetextChildTypes: afterSetextDoc.content[0]?.content?.map((n) => n.type) ?? [],
        afterSetextDashTopCount: afterSetextDashDoc.content.length,
        afterSetextDashChildTypes: afterSetextDashDoc.content[0]?.content?.map((n) => n.type) ?? [],
        afterInlineHtmlSetextTopCount: afterInlineHtmlSetextDoc.content.length,
        afterInlineHtmlSetextChildTypes: afterInlineHtmlSetextDoc.content[0]?.content?.map((n) => n.type) ?? [],
        afterBreakTopCount: afterBreakDoc.content.length,
        afterBreakChildTypes: afterBreakDoc.content[0]?.content?.map((n) => n.type) ?? [],
        listFirstLineCodeTopCount: listFirstLineCodeDoc.content.length,
        listFirstLineCodeChildTypes: listFirstLineCodeDoc.content[0]?.content?.map((n) => n.type) ?? [],
        listAfterHeadingTopCount: listAfterHeadingDoc.content.length,
        listAfterHeadingChildTypes: listAfterHeadingDoc.content[0]?.content?.map((n) => n.type) ?? [],
        orderedSetextTopCount: orderedSetextDoc.content.length,
        orderedSetextChildTypes: orderedSetextDoc.content[0]?.content?.map((n) => n.type) ?? [],
        nestedListHeadingTopCount: nestedListHeadingDoc.content.length,
        nestedListHeadingChildTypes: nestedListHeadingDoc.content[0]?.content?.map((n) => n.type) ?? [],
        listQuoteFenceTopCount: listQuoteFenceDoc.content.length,
        listQuoteFenceChildTypes: listQuoteFenceDoc.content[0]?.content?.map((n) => n.type) ?? [],
        quoteListFenceTopCount: quoteListFenceDoc.content.length,
        quoteListFenceChildTypes: quoteListFenceDoc.content[0]?.content?.map((n) => n.type) ?? [],
        fenceWithQuoteMarkerTopCount: fenceWithQuoteMarkerDoc.content.length,
        fenceWithQuoteMarkerChildTypes: fenceWithQuoteMarkerDoc.content[0]?.content?.map((n) => n.type) ?? [],
        quotedTopCount: quotedDoc.content.length,
        quotedChildTypes: quotedDoc.content[0]?.content?.map((n) => n.type) ?? [],
        tableType: tableDoc.content[0]?.type,
        tableCellCode: tableDoc.content[0]?.content?.[1]?.content?.[0]?.content?.[0]?.content?.[0]?.text ?? '',
        u2028TopCount: u2028Doc.content.length,
        u2028ElapsedMs,
        repeatedListTopCount: repeatedListDoc.content.length,
        repeatedListElapsedMs,
      };
    });
    assert.equal(edgeParseCheck.directTopCount, 1, 'indented </details> code block must not close outer details');
    assert.deepEqual(edgeParseCheck.directChildTypes, ['detailsSummary', 'codeBlock', 'paragraph']);
    assert.equal(edgeParseCheck.afterHeadingTopCount, 1, 'indented </details> after heading must not close outer details');
    assert.deepEqual(edgeParseCheck.afterHeadingChildTypes, ['detailsSummary', 'heading', 'codeBlock', 'paragraph']);
    assert.equal(edgeParseCheck.afterSetextTopCount, 1, 'indented </details> after Setext heading must not close outer details');
    assert.deepEqual(edgeParseCheck.afterSetextChildTypes, ['detailsSummary', 'heading', 'codeBlock', 'paragraph']);
    assert.equal(edgeParseCheck.afterSetextDashTopCount, 1, 'indented </details> after single-dash Setext heading must not close outer details');
    assert.deepEqual(edgeParseCheck.afterSetextDashChildTypes, ['detailsSummary', 'heading', 'codeBlock', 'paragraph']);
    assert.equal(edgeParseCheck.afterInlineHtmlSetextTopCount, 1, 'indented </details> after inline-HTML Setext heading must not close outer details');
    assert.deepEqual(edgeParseCheck.afterInlineHtmlSetextChildTypes, ['detailsSummary', 'heading', 'codeBlock', 'paragraph']);
    assert.equal(edgeParseCheck.afterBreakTopCount, 1, 'indented </details> after thematic break must not close outer details');
    assert.deepEqual(edgeParseCheck.afterBreakChildTypes, ['detailsSummary', 'horizontalRule', 'codeBlock', 'paragraph']);
    assert.equal(edgeParseCheck.listFirstLineCodeTopCount, 1, 'list item starting with indented </details> must not close outer details');
    assert.deepEqual(edgeParseCheck.listFirstLineCodeChildTypes, ['detailsSummary', 'bulletList', 'paragraph']);
    assert.equal(edgeParseCheck.listAfterHeadingTopCount, 1, 'list item indented </details> after heading must not close outer details');
    assert.deepEqual(edgeParseCheck.listAfterHeadingChildTypes, ['detailsSummary', 'bulletList', 'paragraph']);
    assert.equal(edgeParseCheck.orderedSetextTopCount, 1, 'ordered list Setext heading followed by indented </details> must not close outer details');
    assert.deepEqual(edgeParseCheck.orderedSetextChildTypes, ['detailsSummary', 'orderedList', 'paragraph']);
    assert.equal(edgeParseCheck.nestedListHeadingTopCount, 1, 'nested list heading followed by indented </details> must not close outer details');
    assert.deepEqual(edgeParseCheck.nestedListHeadingChildTypes, ['detailsSummary', 'bulletList', 'paragraph']);
    assert.equal(edgeParseCheck.listQuoteFenceTopCount, 1, 'fenced code inside blockquote inside list must not close outer details');
    assert.deepEqual(edgeParseCheck.listQuoteFenceChildTypes, ['detailsSummary', 'bulletList', 'paragraph']);
    assert.equal(edgeParseCheck.quoteListFenceTopCount, 1, 'fenced code inside list inside blockquote must close cleanly before next fence');
    assert.deepEqual(edgeParseCheck.quoteListFenceChildTypes, ['detailsSummary', 'blockquote', 'paragraph']);
    assert.equal(edgeParseCheck.fenceWithQuoteMarkerTopCount, 1, 'quote-prefixed fence line inside top-level fence must not close fence early');
    assert.deepEqual(edgeParseCheck.fenceWithQuoteMarkerChildTypes, ['detailsSummary', 'codeBlock', 'paragraph']);
    assert.equal(edgeParseCheck.u2028TopCount, 1, 'U+2028 whitespace list line must still parse as single details');
    assert.ok(
      edgeParseCheck.u2028ElapsedMs < 200,
      `U+2028 list item parsing must avoid regex backtracking (took ${edgeParseCheck.u2028ElapsedMs.toFixed(1)}ms)`,
    );
    assert.equal(edgeParseCheck.repeatedListTopCount, 1, 'long repeated list markers inside div must still parse as single details');
    assert.ok(
      edgeParseCheck.repeatedListElapsedMs < 200,
      `repeated list marker parsing must stay linear (took ${edgeParseCheck.repeatedListElapsedMs.toFixed(1)}ms)`,
    );
    assert.equal(edgeParseCheck.quotedTopCount, 1, 'blockquote indented </details> after paragraph must not close outer details');
    assert.deepEqual(edgeParseCheck.quotedChildTypes, ['detailsSummary', 'paragraph', 'blockquote', 'paragraph']);
    assert.equal(edgeParseCheck.tableType, 'table', 'single-column table without pipe on line 1 must still parse as table');
    assert.equal(edgeParseCheck.tableCellCode, 'a|b', 'single-column table inline code pipe must survive');

    // 5. Image upload positions (body, non-empty summary with unwrap + Undo, and empty summary) must stay valid.
    await page.goto(new URL('editor-lifecycle.html?uploads', baseUrl).href);
    const uploadEditor = page.locator('.ProseMirror');
    await uploadEditor.waitFor();
    await uploadEditor.locator('p', {hasText: '여기'}).click();
    await page.keyboard.press('End');
    await page.locator('.tiptap-editor-file-input').setInputFiles({
      name: 'A.png',
      mimeType: 'image/png',
      buffer: Buffer.from([137, 80, 78, 71]),
    });
    const finishBtn = page.getByTestId('finish');
    await finishBtn.waitFor({state: 'visible'});
    await page.waitForFunction(() => !document.querySelector('[data-testid="finish"]')?.hasAttribute('disabled'));

    // Wrap, unwrap, and undo back into details while the upload is still in flight.
    await uploadEditor.evaluate(({editor: instance}) => {
      instance.commands.setDetails();
      instance.commands.unsetDetails();
    });
    await uploadEditor.focus();
    await page.keyboard.press('ControlOrMeta+z');
    assert.equal(await uploadEditor.locator('details').count(), 1);
    assert.equal(
      JSON.parse(await page.getByTestId('upload-state').textContent()).failed,
      0,
      'wrapping/unwrapping details must not lose the pending image upload position',
    );
    await finishBtn.click();
    await uploadEditor.locator('details img[alt="A.png"]').waitFor({timeout: 5000});

    // Also verify an upload started inside non-empty <summary> survives unwrapping, AND undoing back into details
    // inserts the image cleanly into the disclosure body without splitting <details>.
    await page.goto(new URL('editor-lifecycle.html?uploads', baseUrl).href);
    await uploadEditor.waitFor();
    await uploadEditor.evaluate(({editor: instance}) => {
      instance.commands.setContent('<details open><summary>Title</summary><p>Body</p></details>');
      instance.commands.setTextSelection(4); // Inside "Title"
    });
    await page.locator('.tiptap-editor-file-input').setInputFiles({
      name: 'A.png',
      mimeType: 'image/png',
      buffer: Buffer.from([137, 80, 78, 71]),
    });
    await page.waitForFunction(() => !document.querySelector('[data-testid="finish"]')?.hasAttribute('disabled'));
    await uploadEditor.evaluate(({editor: instance}) => {
      instance.commands.unsetDetails();
    });
    assert.equal(await uploadEditor.locator('details').count(), 0);
    assert.equal(
      JSON.parse(await page.getByTestId('upload-state').textContent()).failed,
      0,
      'unwrapping details must preserve an upload position started inside summary',
    );
    await uploadEditor.focus();
    await page.keyboard.press('ControlOrMeta+z');
    assert.equal(await uploadEditor.locator('details').count(), 1);
    assert.equal(
      JSON.parse(await page.getByTestId('upload-state').textContent()).failed,
      0,
      'undoing unwrap must preserve the summary upload position',
    );
    await finishBtn.click();
    await uploadEditor.locator('details img[alt="A.png"]').waitFor({timeout: 5000});
    const afterSummaryUndo = await uploadEditor.evaluate(({editor: instance}) => {
      const detailsNodes = instance.getJSON().content.filter((node) => node.type === 'details');
      return {
        detailsCount: detailsNodes.length,
        summaryText: detailsNodes[0]?.content?.[0]?.content?.[0]?.text ?? '',
        childTypes: detailsNodes[0]?.content?.map((node) => node.type) ?? [],
      };
    });
    assert.equal(afterSummaryUndo.detailsCount, 1, 'completing a summary upload must not split details into two blocks');
    assert.equal(afterSummaryUndo.summaryText, 'Title');
    assert.deepEqual(afterSummaryUndo.childTypes.slice(0, 2), ['detailsSummary', 'image']);

    // Verify an upload started inside an EMPTY <summary> survives unwrapping into the first body paragraph.
    await page.goto(new URL('editor-lifecycle.html?uploads', baseUrl).href);
    await uploadEditor.waitFor();
    await uploadEditor.evaluate(({editor: instance}) => {
      instance.commands.setContent('<details open><summary></summary><p>Body</p></details>');
      instance.commands.setTextSelection(2); // Inside empty <summary>
    });
    await page.locator('.tiptap-editor-file-input').setInputFiles({
      name: 'A.png',
      mimeType: 'image/png',
      buffer: Buffer.from([137, 80, 78, 71]),
    });
    await page.waitForFunction(() => !document.querySelector('[data-testid="finish"]')?.hasAttribute('disabled'));
    await uploadEditor.evaluate(({editor: instance}) => {
      instance.commands.unsetDetails();
    });
    assert.equal(await uploadEditor.locator('details').count(), 0);
    assert.equal(
      JSON.parse(await page.getByTestId('upload-state').textContent()).failed,
      0,
      'unwrapping details with an empty summary must preserve the pending upload position',
    );
    await finishBtn.click();
    await uploadEditor.locator('img[alt="A.png"]').waitFor({timeout: 5000});

    // Verify multiple images uploaded from <summary> preserve A, B order (even after unwrap + Undo).
    await page.goto(new URL('editor-lifecycle.html?uploads', baseUrl).href);
    await uploadEditor.waitFor();
    await uploadEditor.evaluate(({editor: instance}) => {
      instance.commands.setContent('<details open><summary>Title</summary><p>Body</p></details>');
      instance.commands.setTextSelection(4); // Inside "Title"
    });
    await page.locator('.tiptap-editor-file-input').setInputFiles([
      {name: 'A.png', mimeType: 'image/png', buffer: Buffer.from([137, 80, 78, 71])},
      {name: 'B.png', mimeType: 'image/png', buffer: Buffer.from([137, 80, 78, 71])},
    ]);
    await page.waitForFunction(() => !document.querySelector('[data-testid="finish"]')?.hasAttribute('disabled'));
    await uploadEditor.evaluate(({editor: instance}) => {
      instance.commands.unsetDetails();
    });
    await uploadEditor.focus();
    await page.keyboard.press('ControlOrMeta+z');
    assert.equal(await uploadEditor.locator('details').count(), 1);
    await finishBtn.click();
    await uploadEditor.locator('details img[alt="B.png"]').waitFor({timeout: 5000});
    const multiSummaryOrder = await uploadEditor.locator('details img').evaluateAll((imgs) =>
      imgs.map((img) => img.getAttribute('alt')),
    );
    assert.deepEqual(multiSummaryOrder, ['A.png', 'B.png'], 'multiple uploads from summary must preserve A, B order');

    // 6. Performance guard: blank-line, single-newline, and pipe-on-line-1 details blocks must stay linear (< 1500ms).
    const perfResult = await page.evaluate(async () => {
      const {markdownToDocument} = await import('/src/components/TiptapEditor/index.ts');
      const blankSeparated = Array.from(
        {length: 500},
        (_, index) => `<details>\n<summary>Item ${index}</summary>\n\nBody ${index}\n\n</details>`,
      ).join('\n\n');
      const singleNewline = Array.from(
        {length: 1000},
        (_, index) => `<details><summary>A|B ${index}</summary>\n|---|\n</details>`,
      ).join('\n');
      const t0 = performance.now();
      const blankDoc = markdownToDocument(blankSeparated);
      const blankMs = performance.now() - t0;
      const t1 = performance.now();
      const tightDoc = markdownToDocument(singleNewline);
      const tightMs = performance.now() - t1;
      return {
        blankCount: blankDoc.childCount,
        blankMs,
        tightCount: tightDoc.childCount,
        tightMs,
      };
    });
    assert.equal(perfResult.blankCount, 500);
    assert.equal(perfResult.tightCount, 1000);
    assert.ok(perfResult.blankMs < 1500, `500 blank-separated details took too long: ${perfResult.blankMs.toFixed(1)}ms`);
    assert.ok(perfResult.tightMs < 1500, `1000 pipe-line1 single-newline details took too long: ${perfResult.tightMs.toFixed(1)}ms`);

    // 7. External editors (StarterKit only, and foreign `details` extension without setLabels) mount safely.
    const externalErrors = [];
    page.on('pageerror', (err) => externalErrors.push(err.message));
    for (const queryString of ['?external', '?external&foreign-details']) {
      await page.goto(new URL('editor-lifecycle.html' + queryString, baseUrl).href);
      const externalDetailsBtn = page.getByTitle('접기/펼치기', {exact: true});
      await externalDetailsBtn.waitFor();
      assert.equal(
        await externalDetailsBtn.isDisabled(),
        true,
        `details button must be disabled for ${queryString}`,
      );
    }
    assert.deepEqual(externalErrors, [], 'external editors with/without foreign details must not throw');
  } finally {
    await context.close();
  }
}
