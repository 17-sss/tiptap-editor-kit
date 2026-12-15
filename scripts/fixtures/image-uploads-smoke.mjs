import assert from 'node:assert/strict';

const image = (name) => ({name, mimeType: 'image/png', buffer: Buffer.from('image')});
const blocks = (editor) => editor.evaluate((el) =>
  el.editor.getJSON().content.map((node) => node.type === 'image' ? node.attrs.alt : node.content?.[0]?.text ?? ''));

export async function smokeImageUploads(browser, url) {
  const page = await browser.newPage({viewport: {width: 1050, height: 710}});
  const editor = page.locator('.ProseMirror');
  const endOfFirstLine = async () => {
    await page.keyboard.press('End');
    await page.waitForFunction(() => {
      const {selection: {from, empty}} = document.querySelector('.ProseMirror').editor.state;
      return empty && from === 3;
    });
  };
  const input = page.locator('.tiptap-editor-file-input');
  const fixture = new URL('editor-lifecycle.html?uploads', url);
  await page.goto(fixture.href);
  await editor.locator('p').first().click();
  await endOfFirstLine();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', {name: '이미지 추가'}).click();
  const names = ['A.png', 'B.png', 'C.png'];
  await (await chooser).setFiles(names.map(image));
  await editor.locator('p').last().click();
  await page.keyboard.press('Home');
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('Shift+ArrowRight');
  await page.waitForFunction(() => {
    const {doc, selection} = document.querySelector('.ProseMirror').editor.state;
    return doc.textBetween(selection.from, selection.to) === '나중';
  });
  const outside = page.getByRole('textbox', {name: 'Outside'});
  await outside.focus();
  await page.evaluate(() => document.querySelector('[data-testid=finish]').click());
  await editor.locator('img[alt="C.png"]').waitFor();
  assert.deepEqual(await blocks(editor), ['여기', ...names, '나중 선택']);
  assert.ok(await outside.evaluate((el) => document.activeElement === el));
  assert.equal(await editor.evaluate((el) => {
    const {doc, selection} = el.editor.state;
    return doc.textBetween(selection.from, selection.to);
  }), '나중');

  const button = (name) => page.getByRole('button', {name, exact: true});
  const finish = () => button('Finish upload').click();
  const events = async () => JSON.parse(await page.getByTestId('upload-events').textContent());
  const choose = (...files) => input.setInputFiles(files.map(image));
  const reset = async (params = '') => {
    await page.goto(fixture.href + params);
    await editor.locator('p').first().click();
    await endOfFirstLine();
  };
  const inserted = (name) => editor.locator('img[alt="' + name + '"]').waitFor();
  await reset('&limit=5');
  await choose('one.png', 'retry.png', 'three.png', 'four.png', 'permanent.png');
  await inserted('four.png');
  assert.equal(await page.getByRole('button', {name: /다시 시도/}).count(), 1);
  await editor.locator('p').first().click({position: {x: 1, y: 8}});
  await page.keyboard.type('!');
  await button('다시 시도 retry.png').click();
  await inserted('retry.png');
  assert.deepEqual(await blocks(editor), ['!여기', 'one.png', 'retry.png', 'three.png', 'four.png', '', '나중 선택']);
  assert.deepEqual(await events(), ['start:one.png', 'start:retry.png', 'start:three.png', 'start:four.png', 'start:permanent.png', 'start:retry.png']);
  await button('제외 permanent.png').click();

  await reset();
  await input.setInputFiles([
    {...image('bad.txt'), mimeType: 'text/plain'},
    image('ok.png'),
    {...image('large.png'), buffer: Buffer.alloc(5 * 1024 * 1024 + 1)},
    image('also.png'), image('last.png'), image('overflow.png'),
  ]);
  await inserted('last.png');
  assert.deepEqual(await events(), ['start:ok.png', 'start:also.png', 'start:last.png']);
  assert.equal(await page.locator('[data-status="error"]').count(), 3);
  assert.equal(await page.getByRole('button', {name: /다시 시도/}).count(), 0);

  await reset();
  await choose('late.png', 'queued.png');
  await button('Toggle view-only').click();
  await page.locator('.ProseMirror[contenteditable=false]').waitFor();
  await choose('blocked.png');
  await finish();
  await inserted('queued.png');
  await button('Toggle view-only').click();
  await page.locator('.ProseMirror[contenteditable=true]').waitFor();
  assert.deepEqual(await events(), ['start:late.png', 'finish:late.png', 'start:queued.png']);
  assert.deepEqual(await blocks(editor), ['여기', 'late.png', 'queued.png', '나중 선택']);

  for (const action of ['Switch document', 'Replace content', 'Unmount']) {
    await reset();
    await choose('retry.png', 'late.png', 'queued.png');
    await button(action).click();
    await page.locator('[data-status]').first().waitFor({state: 'detached'});
    if (action !== 'Unmount') {
      await choose('new-document.png');
      await inserted('new-document.png');
    }
    await finish();
    assert.deepEqual(await events(), [
      'start:retry.png', 'start:late.png', 'abort:late.png',
      ...(action === 'Unmount' ? [] : ['start:new-document.png']), 'finish:late.png',
    ]);
    assert.equal(await editor.locator('img[alt="late.png"]').count(), 0);
  }

  await reset();
  await choose('late.png', 'queued.png');
  await button('업로드 취소 late.png').click();
  await inserted('queued.png');
  await finish();
  assert.deepEqual(await events(), ['start:late.png', 'abort:late.png', 'start:queued.png', 'finish:late.png']);
  assert.equal(await editor.locator('img[alt="late.png"]').count(), 0);

  await reset();
  await choose('retry.png', 'late.png', 'queued.png');
  await editor.evaluate((el) => el.editor.commands.deleteRange({from: 0, to: el.editor.state.doc.firstChild.nodeSize}));
  await finish();
  assert.deepEqual(await blocks(editor), ['나중 선택']);
  assert.equal(await page.getByText(/삽입할 위치가 사라졌습니다/).count(), 3);
  assert.deepEqual(await events(), ['start:retry.png', 'start:late.png', 'abort:late.png', 'finish:late.png']);

  for (const method of ['paste', 'drop']) {
    await reset();
    await editor.evaluate((el, method) => {
      const data = new DataTransfer();
      data.items.add(new File(['image'], 'late.png', {type: 'image/png'}));
      const init = {bubbles: true, cancelable: true};
      const {left, top} = el.editor.view.coordsAtPos(el.editor.state.doc.content.size - 1);
      el.dispatchEvent(method === 'paste'
        ? new ClipboardEvent('paste', {...init, clipboardData: data})
        : new DragEvent('drop', {...init, dataTransfer: data, clientX: left, clientY: top + 4}));
    }, method);
    await editor.locator('p').first().click({position: {x: 1, y: 8}});
    await page.keyboard.type('!');
    await finish();
    await inserted('late.png');
    assert.deepEqual(await blocks(editor), method === 'paste'
      ? ['!여기', 'late.png', '나중 선택']
      : ['!여기', '나중 선택', 'late.png', '']);
  }

  await reset('&base64');
  await choose('inline.png');
  await inserted('inline.png');
  assert.match(await editor.locator('img[alt="inline.png"]').getAttribute('src'), /^data:image\/png;base64,/);
  await page.close();
}

export async function smokeUploadSaves(browser, url) {
  const page = await browser.newPage();
  const editor = page.locator('.ProseMirror');
  const state = async () => JSON.parse(await page.getByTestId('upload-state').textContent());
  const saves = () => page.getByTestId('saves').textContent();
  const button = (name) => page.getByRole('button', {name, exact: true});
  const fixture = new URL('editor-lifecycle.html?uploads&toolbar', url);
  await page.addInitScript(() => {
    window.hostSaves = 0;
    window.addEventListener('keydown', (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        window.hostSaves++;
      }
    });
  });
  await page.goto(fixture.href);
  await editor.locator('p').first().click();
  await page.locator('.tiptap-editor-file-input').setInputFiles(['A.png', 'retry.png', 'C.png'].map(image));
  assert.deepEqual(await state(), {pending: 3, failed: 0});
  await editor.press('Control+s');
  assert.equal(await saves(), '[]');
  assert.ok(await button('저장').isDisabled());
  assert.ok(await button('다른 이름으로 저장').isDisabled());
  await button('Finish upload').click();
  await editor.locator('img[alt="C.png"]').waitFor();
  assert.deepEqual(await state(), {pending: 0, failed: 1});
  await editor.press('Meta+Shift+s');
  assert.equal(await saves(), '[]');
  assert.ok(await button('저장').isDisabled());
  assert.ok(await button('다른 이름으로 저장').isDisabled());
  await page.locator('.tiptap-editor-document-dirty').waitFor();
  await button('다시 시도 retry.png').click();
  await editor.locator('img[alt="retry.png"]').waitFor();
  await button('저장').click();
  assert.equal(await saves(), '["save"]');
  await page.locator('.tiptap-editor-file-input').setInputFiles(image('permanent.png'));
  await button('제외 permanent.png').waitFor();
  assert.equal(await page.getByText('저장됨', {exact: true}).count(), 0);
  await button('제외 permanent.png').click();
  await editor.press('Control+Shift+s');
  assert.equal(await saves(), '["save","save-as"]');
  assert.deepEqual(await state(), {pending: 0, failed: 0});
  assert.equal(await page.evaluate(() => window.hostSaves), 0);

  for (const params of ['?uploads', '?uploads&toolbar&app-shortcut']) {
    await page.goto(new URL('editor-lifecycle.html' + params, url).href);
    await editor.press('Control+s');
    assert.equal(await page.evaluate(() => window.hostSaves), 1);
    assert.equal(await saves(), '[]');
    await page.locator('.tiptap-editor-file-input').setInputFiles(image('late.png'));
    assert.deepEqual(await state(), {pending: 1, failed: 0});
    await button('Switch document').click();
    assert.deepEqual(await state(), {pending: 0, failed: 0});
    if (params.includes('toolbar')) {
      await button('저장').click();
      assert.equal(await saves(), '["save"]');
    }
  }
  await page.close();
}
