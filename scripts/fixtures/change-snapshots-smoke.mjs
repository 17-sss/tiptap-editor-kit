import assert from 'node:assert/strict';

export async function smokeChangeSnapshots(browser, url) {
  const page = await browser.newPage();
  try {
    await page.goto(new URL('editor-lifecycle.html?snapshots', url).href);
    const editors = page.locator('.ProseMirror');
    await editors.nth(1).waitFor();
    const result = await editors.evaluateAll(([a, b]) => {
      // Count the actual document conversions, including a delayed read that
      // does not go through the live editor's getHTML or getJSON methods.
      const serializer = window.DOMSerializer.fromSchema(a.editor.schema);
      const node = Object.getPrototypeOf(a.editor.state.doc);
      const {serializeFragment} = serializer;
      const {toJSON} = node;
      const counts = {html: 0, json: 0};
      serializer.serializeFragment = function (...args) {
        if (!args[2]) counts.html++;
        return serializeFragment.apply(this, args);
      };
      node.toJSON = function (...args) {
        if (this.type === a.editor.schema.topNodeType) counts.json++;
        return toJSON.apply(this, args);
      };
      try {
        const append = (editor, text) => editor.chain().setTextSelection(editor.state.doc.content.size - 1).insertContent(text).run();
        append(a.editor, 'A');
        append(b.editor, '1');
        append(a.editor, 'B');
        const [first, other, last] = window.snapshots;
        const unread = {...counts};
        const html = first.html;
        const htmlAgain = first.html;
        const htmlOnly = {...counts};
        const json = first.json;
        const cached = first.json === json;
        const both = {...counts};
        const lastJSON = last.json.content[0].content[0].text;
        return {
          unread, htmlOnly, both, jsonOnly: {...counts}, cached,
          sameEditor: first.editor === a.editor && last.editor === first.editor && other.editor === b.editor,
          html, htmlAgain, json: json.content[0].content[0].text,
          other: other.html, last: last.html, lastJSON,
        };
      } finally {
        serializer.serializeFragment = serializeFragment;
        node.toJSON = toJSON;
      }
    });
    assert.deepEqual(result.unread, {html: 0, json: 0});
    assert.deepEqual(result.htmlOnly, {html: 1, json: 0});
    assert.deepEqual(result.both, {html: 1, json: 1});
    assert.deepEqual(result.jsonOnly, {html: 1, json: 2});
    assert.ok(result.cached && result.sameEditor);
    assert.deepEqual([result.html, result.htmlAgain, result.json], ['<p>첫째A</p>', '<p>첫째A</p>', '첫째A']);
    assert.deepEqual([result.other, result.last, result.lastJSON], ['<p>둘째1</p>', '<p>첫째AB</p>', '첫째AB']);

    // Compose Korean text through Chromium's IME events while the other editor updates.
    const session = await page.context().newCDPSession(page);
    await editors.first().locator('p').click();
    await page.keyboard.press('End');
    for (const text of ['ㅎ', '하', '한']) {
      await session.send('Input.imeSetComposition', {text, selectionStart: 1, selectionEnd: 1});
    }
    await editors.nth(1).evaluate(({editor}) => editor.commands.insertContent('2'));
    assert.equal(await page.evaluate(() => window.snapshots.length), 4);
    await session.send('Input.insertText', {text: '한'});
    await page.waitForFunction(() => window.snapshots.length >= 5);
    await page.keyboard.insertText('글');
    await page.waitForFunction(() => window.snapshots.length >= 6);
    await session.detach();
    assert.deepEqual(await page.evaluate(() => window.snapshots.slice(3).map(({html}) => html)), [
      '<p>둘째12</p>', '<p>첫째AB한</p>', '<p>첫째AB한글</p>',
    ]);
  } finally {
    await page.close();
  }
}
