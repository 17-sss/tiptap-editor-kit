import assert from 'node:assert/strict';

async function dragSelection(page, editor) {
  const paragraph = editor.locator(':scope > p').first();
  await paragraph.click({position: {x: 2, y: 10}});
  const {left, right, y} = await paragraph.evaluate((p) => {
    const text = p.querySelector('strong').nextSibling;
    const range = document.createRange();
    range.setStart(text, 1);
    range.setEnd(text, text.length - 1);
    const rect = range.getBoundingClientRect();
    return {left: rect.left, right: rect.right, y: rect.y + rect.height / 2};
  });
  await page.mouse.move(left, y);
  await page.mouse.down();
  await page.mouse.move(right, y, {steps: 8});
  await page.mouse.up();
  await page.waitForFunction(() => getSelection()?.toString() === '선택');
}

export async function smokeSelectedBlocks(browser, url) {
  const page = await browser.newPage({viewport: {width: 1440, height: 850}});
  try {
    await page.goto(new URL('markdown-editor.html', url).href);
    const editor = page.locator('.ProseMirror');
    const toolbar = page.getByRole('toolbar');
    const button = (name) => toolbar.getByRole('button', {name, exact: true});
    const quote = () => button('Blockquote').click();
    const code = () => button('Code block').first().click();
    const callout = async () => {
      await button('Callout').click();
      await page.getByLabel('Callout border width').selectOption('3px');
      await page.keyboard.press('Escape');
    };
    const snapshot = () => editor.evaluate((el) => el.editor.getJSON());
    const set = (html, from, to = from) => editor.evaluate(({editor}, [html, from, to]) => {
      editor.commands.setContent(html);
      editor.view.focus();
      if (from !== undefined) editor.commands.setTextSelection({from, to});
      return editor.getJSON();
    }, [html, from, to]);
    const checkUndo = async (before) => {
      await button('Undo').click();
      assert.deepEqual(await snapshot(), before);
    };

    const original = await set('<p><strong>앞</strong> 선택 <em>뒤</em></p>');
    for (const [type, apply] of [
      ['callout', callout], ['blockquote', quote], ['codeBlock', code],
      ['codeBlock', async () => {
        await button('Code block').last().click();
        await page.getByRole('menuitem', {name: 'Python', exact: true}).click();
        await editor.locator('pre code.language-python').waitFor();
      }],
      ['blockquote', () => page.keyboard.press('ControlOrMeta+Shift+b')],
      ['codeBlock', () => page.keyboard.press('ControlOrMeta+Alt+c')],
    ]) {
      await dragSelection(page, editor);
      const selection = () => editor.evaluate(({editor}) => editor.state.selection.toJSON());
      const selected = await selection();
      await apply();
      const {content} = await snapshot();
      assert.deepEqual(content.map((node) => node.type), ['paragraph', type, 'paragraph']);
      assert.deepEqual(content[0].content, [original.content[0].content[0], {type: 'text', text: ' '}]);
      assert.deepEqual(content[2].content, [{type: 'text', text: ' '}, original.content[0].content[2]]);
      const inner = type === 'codeBlock' ? content[1] : content[1].content[0];
      assert.deepEqual(inner.content, [{type: 'text', text: '선택'}]);
      await checkUndo(original);
      assert.deepEqual(await selection(), selected, type);
    }

    for (const [from, to] of [[3, 3], [1, 7]]) {
      const before = await set('<p>앞 선택 뒤</p>', from, to);
      await quote();
      assert.deepEqual((await snapshot()).content[0].content, before.content);
      await checkUndo(before);
    }
    for (const [from, to, expected] of [
      [21, 8, '<p>before </p><blockquote><p>first</p><p>second</p></blockquote><p> after</p>'],
      [8, 15, '<p>before </p><blockquote><p>first</p></blockquote><p>second after</p>'],
      [13, 21, '<p>before first</p><blockquote><p>second</p></blockquote><p> after</p>'],
    ]) {
      const before = await set('<p>before first</p><p>second after</p>', from, to);
      await quote();
      assert.equal(await editor.evaluate((el) => el.editor.getHTML()), expected);
      await checkUndo(before);
    }

    const heading = await set('<h5 id="source">앞 <u>선택</u> 뒤</h5>', 3, 5);
    await quote();
    assert.equal(await editor.evaluate((el) => el.editor.getHTML()),
      '<h5 id="source">앞 </h5><blockquote><h5><u>선택</u></h5></blockquote><h5> 뒤</h5><p></p>');
    await checkUndo(heading);
    const split = await set('<h3 id="split">ABCD</h3>', 3);
    await editor.evaluate(({editor}) => editor.commands.closeHistoryGroup());
    await page.keyboard.press('Enter');
    assert.deepEqual(await editor.locator('h3').evaluateAll((nodes) => nodes.map((node) => node.id)), ['split', '']);
    await checkUndo(split);
    await button('Redo').click();
    assert.deepEqual(await editor.locator('h3').evaluateAll((nodes) => nodes.map((node) => node.id)), ['split', '']);

    for (const [type, atom] of [
      ['inlineImage', '<img data-tiptap-inline-image src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" alt="test">'],
      ['inlineMath', '<span data-type="inline-math" data-latex="x+y"></span>'],
    ]) {
      const html = `<p>a x${atom}y b</p><p>end</p>`;
      const shortcut = () => page.keyboard.press('ControlOrMeta+Alt+c');
      for (const [from, to, apply] of [[3, 6, code], [1, 8, code], [2, 2, shortcut], [1, 13, shortcut]]) {
        const before = await set(html, from, to);
        assert.equal(before.content[0].content[1].type, type);
        await apply();
        assert.deepEqual(await snapshot(), before, `${type} ${from}-${to}`);
      }
      const before = await set(html, 1);
      await button('Code block').last().click();
      await page.getByRole('menuitem', {name: 'Python', exact: true}).click();
      assert.deepEqual(await snapshot(), before);
      assert.deepEqual(await editor.evaluate(({editor}) => {
        editor.commands.setNodeSelection(4);
        return [editor.can().toggleCodeBlock(), editor.commands.toggleCodeBlock(), editor.commands.setCodeBlock()];
      }), [false, false, false]);
      assert.deepEqual(await snapshot(), before);

      await set(html, 1);
      await page.keyboard.type('``` ');
      const typed = await snapshot();
      assert.equal(typed.content[0].content[0].text, '``` a x');
      assert.equal(typed.content[0].content[1].type, type);

      // A selection beside an atom can still be converted independently.
      await set(html, 1, 3);
      await code();
      const converted = await snapshot();
      assert.equal(converted.content[0].type, 'codeBlock');
      assert.equal(converted.content[1].content[1].type, type);
      await checkUndo(before);
    }
    const lines = await set('<p>one<br>two</p>', 2);
    await code();
    assert.equal((await snapshot()).content[0].content[0].text, 'one\ntwo');
    await checkUndo(lines);
    await set('<p>abc</p>', 1);
    await page.keyboard.type('```js ');
    assert.equal((await snapshot()).content[0].attrs.language, 'js');

    // Splitting would leave the first list item without its required paragraph.
    const list = await set('<ul><li><p>first item</p></li></ul>', 3, 8);
    await quote();
    assert.deepEqual(await snapshot(), list);

    for (const html of [
      '<ul><li><p>first</p></li><li><p>second</p></li></ul>',
      '<table><tr><td><p>first</p></td><td><p>second</p></td></tr></table>',
    ]) {
      const before = await set(html);
      await editor.evaluate(({editor}) => {
        const positions = [];
        editor.state.doc.descendants((node, pos) => { if (node.isText) positions.push(pos + 2); });
        editor.commands.setTextSelection({from: positions[0], to: positions[1]});
      });
      for (const apply of [quote, callout, code]) {
        await apply();
        assert.deepEqual(await snapshot(), before);
      }
    }
  } finally {
    await page.close();
  }
}
