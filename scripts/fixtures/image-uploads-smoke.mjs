import assert from 'node:assert/strict';

const image = (name) => ({name, mimeType: 'image/png', buffer: Buffer.from('image')});
const blocks = (editor) => editor.evaluate((el) =>
  el.editor.getJSON().content.map((node) => node.type === 'image' ? node.attrs.alt : node.content?.[0]?.text ?? ''));

async function openPanel(page) {
  const trigger = page.locator('.tiptap-editor-upload-trigger');
  if (await trigger.getAttribute('aria-expanded') === 'false') await trigger.click();
}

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
  await openPanel(page);
  assert.equal(await page.getByRole('button', {name: /다시 시도/}).count(), 1);
  await editor.locator('p').first().click({position: {x: 1, y: 8}});
  await page.keyboard.type('!');
  await openPanel(page);
  await button('다시 시도 retry.png').click();
  await inserted('retry.png');
  assert.deepEqual(await blocks(editor), ['!여기', 'one.png', 'retry.png', 'three.png', 'four.png', '', '나중 선택']);
  assert.deepEqual(await events(), ['start:one.png', 'start:retry.png', 'start:three.png', 'start:four.png', 'start:permanent.png', 'start:retry.png']);
  await button('제외 permanent.png').click();

  // The native chooser may finish after both the document and selection moved.
  await reset('&limit=6');
  await editor.evaluate(({editor}) => editor.commands.setTextSelection(2));
  const waiting = page.waitForEvent('filechooser');
  await button('이미지 추가').click();
  const pendingPicker = await waiting;
  await editor.evaluate(({editor}) => {
    editor.commands.insertContentAt(1, '먼저');
    editor.commands.setTextSelection(editor.state.doc.content.size - 1);
  });
  const batch = ['retry-a.png', 'retry-b.png', 'C.png', 'retry-d.png', 'E.png', 'retry-f.png'];
  await pendingPicker.setFiles(batch.map(image));
  await inserted('E.png');
  await openPanel(page);
  const retries = [batch[5], batch[1], batch[0], batch[3]];
  for (const name of retries) {
    await button('다시 시도 ' + name).click();
    await inserted(name);
  }
  assert.deepEqual(await blocks(editor), ['먼저여', ...batch, '기', '나중 선택']);
  assert.deepEqual(await events(), [...batch, ...retries].map((name) => 'start:' + name));

  await reset();
  await input.setInputFiles([
    {...image('bad.txt'), mimeType: 'text/plain'},
    image('ok.png'),
    {...image('large.png'), buffer: Buffer.alloc(5 * 1024 * 1024 + 1)},
    image('also.png'), image('last.png'), image('overflow.png'),
  ]);
  await inserted('last.png');
  assert.deepEqual(await events(), ['start:ok.png', 'start:also.png', 'start:last.png']);
  await openPanel(page);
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
    await page.locator('.tiptap-editor-upload-trigger').waitFor({state: 'detached'});
    assert.deepEqual(JSON.parse(await page.getByTestId('upload-state').textContent()), {pending: 0, failed: 0}, action);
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
  await openPanel(page);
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
  await openPanel(page);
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
  assert.deepEqual(await editor.evaluate(async ({editor}) => {
    const {serializeDocumentFile} = await import('/src/components/TiptapEditor/documentFiles.ts');
    const save = format => serializeDocumentFile(editor, format, 'test');
    return [JSON.parse(save('json')).content.length, save('html').includes('<p></p>'), save('markdown').includes('\n\n\n')];
  }), [3, false, false]);

  await reset();
  await choose('late.png');
  await button('Switch document').click();
  await page.waitForFunction(() => JSON.parse(document.querySelector('[data-testid=states-by-key]').textContent)[1]);
  assert.deepEqual(JSON.parse(await page.getByTestId('states-by-key').textContent()), {
    0: {pending: 0, failed: 0}, 1: {pending: 0, failed: 0},
  });
  await page.goto(new URL('editor-lifecycle.html?swap', url).href);
  const oldPicker = page.waitForEvent('filechooser');
  await button('이미지 추가').click();
  const selection = await oldPicker;
  await button('Switch editor').click();
  await editor.getByText('Second').waitFor();
  await selection.setFiles([image('old.png')]);
  assert.equal(await editor.locator('img').count(), 0);
  await choose('new.png');
  await inserted('new.png');
  assert.equal(await editor.locator('img').count(), 1);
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
  await openPanel(page);
  await button('다시 시도 retry.png').click();
  await editor.locator('img[alt="retry.png"]').waitFor();
  await button('저장').click();
  assert.equal(await saves(), '["save"]');
  await page.locator('.tiptap-editor-file-input').setInputFiles(image('permanent.png'));
  await openPanel(page);
  await button('제외 permanent.png').waitFor();
  assert.equal(await page.getByText('저장됨', {exact: true}).count(), 0);
  await button('제외 permanent.png').click();
  await editor.press('Control+Shift+s');
  assert.equal(await saves(), '["save","save-as"]');
  assert.deepEqual(await state(), {pending: 0, failed: 0});
  assert.equal(await page.evaluate(() => window.hostSaves), 0);

  await page.goto(fixture.href);
  await editor.locator('p').first().click();
  await editor.press('End');
  const input = page.locator('.tiptap-editor-file-input');
  await input.setInputFiles(['one.png', 'retry.png', 'late.png'].map(image));
  assert.deepEqual(await state(), {pending: 1, failed: 1});
  await button('Toggle lock').click();
  await page.locator('.ProseMirror[contenteditable=false]').waitFor();
  await input.setInputFiles(image('blocked.png'));
  assert.deepEqual(await state(), {pending: 1, failed: 1});
  await button('Finish upload').click();
  await editor.locator('img[alt="late.png"]').waitFor();
  await button('Toggle lock').click();
  assert.deepEqual(await state(), {pending: 0, failed: 1});
  assert.ok(await button('저장').isDisabled());
  await editor.press('Control+s');
  assert.equal(await saves(), '[]');
  await openPanel(page);
  await button('다시 시도 retry.png').click();
  await editor.locator('img[alt="retry.png"]').waitFor();
  assert.deepEqual(await blocks(editor), ['여기', 'one.png', 'retry.png', 'late.png', '', '나중 선택']);
  assert.ok(await button('저장').isEnabled());

  // The host reflects every edit back as Markdown without switching documents.
  await page.goto(fixture.href + '&echo-markdown');
  await editor.locator('p').first().click();
  await page.keyboard.press('End');
  await page.locator('.tiptap-editor-file-input').setInputFiles(['retry.png', 'late.png'].map(image));
  await page.getByTestId('finish').waitFor();
  await page.keyboard.type('Z');
  assert.deepEqual(await state(), {pending: 1, failed: 1});
  assert.equal(await editor.evaluate(({editor}) => editor.state.selection.from), 4);
  await page.keyboard.press('Control+z');
  assert.deepEqual(await blocks(editor), ['여기', '나중 선택']);
  await button('Finish upload').click();
  await editor.locator('img[alt="late.png"]').waitFor();
  assert.deepEqual(await state(), {pending: 0, failed: 1});
  await openPanel(page);
  await button('다시 시도 retry.png').click();
  await editor.locator('img[alt="retry.png"]').waitFor();
  assert.deepEqual(await blocks(editor), ['여기', 'retry.png', 'late.png', '', '나중 선택']);
  await button('Switch document').click();
  assert.equal(await editor.evaluate(({editor}) => editor.can().undo()), false);

  for (const format of ['json-reordered', 'json-defaults']) {
    await page.goto(fixture.href + '&echo=' + format);
    await editor.locator('p').first().click();
    await page.keyboard.press('End');
    await input.setInputFiles(image('late.png'));
    await page.keyboard.type('Z');
    assert.deepEqual(await state(), {pending: 1, failed: 0}, format);
    assert.equal(await editor.evaluate(({editor}) => editor.state.selection.from), 4, format);
    await editor.press('Control+z');
    assert.deepEqual(await blocks(editor), ['여기', '나중 선택']);
    await editor.press('Control+Shift+z');
    assert.deepEqual(await blocks(editor), ['여기Z', '나중 선택']);
    await button('Finish upload').click();
    await editor.locator('img[alt="late.png"]').waitFor();
    // The upload started before the newly typed Z at the same position.
    assert.deepEqual(await blocks(editor), ['여기', 'late.png', 'Z', '나중 선택']);
    await editor.press('Control+z');
    assert.deepEqual(await blocks(editor), ['여기Z', '나중 선택']);
    await input.setInputFiles(image('A.png'));
    await button('Switch document').click();
    assert.deepEqual(await state(), {pending: 0, failed: 0});
    assert.equal(await editor.evaluate(({editor}) => editor.can().undo() || editor.can().redo()), false);
  }

  // Re-rendering the original prop must not overwrite newer, local edits.
  await page.goto(fixture.href + '&json-seed');
  await editor.locator('p').first().click();
  await page.keyboard.press('End');
  await page.keyboard.type('Z');
  await input.setInputFiles(image('late.png'));
  await button('Refresh content').click();
  assert.deepEqual(await blocks(editor), ['여기Z', '나중 선택']);
  assert.deepEqual(await state(), {pending: 1, failed: 0});
  await editor.press('Control+z');
  assert.deepEqual(await blocks(editor), ['여기', '나중 선택']);
  assert.ok(await editor.evaluate(({editor}) => editor.can().redo()));
  await button('Align content').click();
  assert.equal(await editor.evaluate(({editor}) => editor.state.doc.firstChild.attrs.textAlign), 'right');
  assert.equal(await editor.evaluate(({editor}) => editor.can().undo() || editor.can().redo()), false);
  assert.deepEqual(await state(), {pending: 0, failed: 0});
  await button('Finish upload').click();
  assert.deepEqual(await blocks(editor), ['여기', '나중 선택']);

  await checkInvalidJSON(page, fixture.href);

  for (const format of ['html', 'json', 'json-defaults']) {
    // The reflected snapshot omits the caption placeholder. Preserve the
    // pending retry and history in the live document that still contains it.
    await page.goto(fixture.href + '&echo=' + format);
    await editor.locator('p').last().click();
    await page.keyboard.press('End');
    await input.setInputFiles(['retry.png', 'done.png'].map(image));
    await editor.locator('img[alt="done.png"]').waitFor();
    assert.deepEqual(await state(), {pending: 0, failed: 1});
    await editor.locator(':scope > [data-tiptap-trailing]').waitFor();
    await editor.press('Control+z');
    assert.deepEqual(await blocks(editor), ['여기', '나중 선택']);
    await editor.press('Control+Shift+z');
    await editor.locator('img[alt="done.png"]').waitFor();
    assert.deepEqual(await state(), {pending: 0, failed: 1});
  }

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

async function checkInvalidJSON(page, fixture) {
  const editor = page.locator('.ProseMirror');
  const hint = () => editor.locator(':scope > :first-child').evaluate((el) => getComputedStyle(el, '::before').content);
  const input = page.locator('.tiptap-editor-file-input');
  const button = (name) => page.getByRole('button', {name, exact: true});
  const state = async () => JSON.parse(await page.getByTestId('upload-state').textContent());
  // Reject a malformed update before it can discard the current draft.
  await page.goto(fixture + '&json-seed');
  await editor.locator('p').first().click();
  await page.keyboard.press('End');
  await page.keyboard.type('Z');
  await input.setInputFiles(image('late.png'));
  const invalidJSON = page.getByRole('alert').filter({hasText: 'JSON'});
  for (const action of ['Unknown node', 'Nested paragraphs']) {
    await button(action).click();
    assert.deepEqual(await blocks(editor), ['여기Z', '나중 선택'], action);
    assert.deepEqual(await state(), {pending: 1, failed: 0});
    assert.equal(await editor.evaluate(({editor}) => editor.state.selection.from), 4);
    assert.ok(await invalidJSON.isVisible());
    await button('Refresh content').click();
    assert.equal(await invalidJSON.count(), 0);
    assert.deepEqual(await blocks(editor), ['여기Z', '나중 선택']);
  }
  await editor.press('Control+z');
  assert.deepEqual(await blocks(editor), ['여기', '나중 선택']);
  await editor.press('Control+Shift+z');
  await button('Unknown node').click();
  await button('Switch document').click();
  assert.ok(await invalidJSON.isVisible());
  assert.ok(await editor.evaluate(({editor}) => editor.isEmpty && !editor.can().undo()));
  assert.equal(await hint(), 'none');
  assert.deepEqual(await state(), {pending: 0, failed: 0});
  assert.ok(await button('저장').isDisabled());
  assert.ok(await button('다른 이름으로 저장').isDisabled());
  await editor.press('Control+s');
  await editor.press('Control+Shift+s');
  assert.equal(await page.getByTestId('saves').textContent(), '[]');
  await button('Empty document').click();
  assert.equal(await invalidJSON.count(), 0);
  assert.ok(await editor.evaluate(({editor}) => editor.isEmpty && editor.isEditable));
  assert.equal(await hint(), '"내용을 입력하세요."');
  assert.ok(await button('저장').isEnabled());
  assert.equal(await page.locator('.tiptap-editor-document-dirty').count(), 0);

  await button('Unknown node').click();
  await button('Switch document').click();
  assert.ok(await button('저장').isDisabled());
  await button('Refresh content').click();
  assert.deepEqual(await blocks(editor), ['여기', '나중 선택']);
  assert.equal(await invalidJSON.count(), 0);
  assert.ok(await button('저장').isEnabled());
  assert.equal(await page.locator('.tiptap-editor-document-dirty').count(), 0);

  await page.goto(fixture + '&json-seed&invalid-json');
  await editor.waitFor();
  assert.ok(await invalidJSON.isVisible());
  assert.ok(await editor.evaluate(({editor}) => editor.isEmpty && !editor.can().undo() && !editor.isEditable));
  assert.equal(await hint(), 'none');
  assert.ok(await button('저장').isDisabled());
  const openFile = page.waitForEvent('filechooser');
  await button('열기').click();
  await (await openFile).setFiles({name: 'recovered.md', mimeType: 'text/markdown', buffer: Buffer.from('Recovered')});
  await editor.getByText('Recovered').waitFor();
  assert.equal(await invalidJSON.count(), 0);
  assert.ok(await editor.evaluate(({editor}) => editor.isEditable && !editor.can().undo()));
  assert.ok(await button('저장').isEnabled());
  assert.equal(await page.locator('.tiptap-editor-document-dirty').count(), 0);
  assert.equal(await page.locator('.tiptap-editor-document-name').innerText(), 'recovered.md');
  await editor.press('End');
  await page.keyboard.type('Z');
  await button('Nested paragraphs').click();
  assert.ok(await invalidJSON.isVisible());
  assert.deepEqual(await blocks(editor), ['RecoveredZ']);
  assert.ok(await editor.evaluate(({editor}) => editor.isEditable && editor.can().undo()));
  assert.equal(await page.locator('.tiptap-editor-document-dirty').count(), 1);
}

export async function smokeUploadPanel(browser, url, artifactDir) {
  const page = await browser.newPage({viewport: {width: 1060, height: 780}});
  const editor = page.locator('.ProseMirror');
  const content = page.locator('.tiptap-editor-content-box');
  const trigger = page.locator('.tiptap-editor-upload-trigger');
  const region = page.getByRole('region', {name: '이미지 업로드 상태'});
  const choose = (...files) => page.locator('.tiptap-editor-file-input').setInputFiles(files.map(image));
  const focus = () => page.evaluate(() => document.activeElement.getAttribute('aria-label'));
  try {
    await page.goto(new URL('editor-lifecycle.html?uploads', url).href);
    await editor.locator('p').first().click();
    await choose('first.png', 'late.png', 'retry.png');
    await editor.locator('img[alt="first.png"]').waitFor();
    assert.match(await trigger.innerText(), /1 \/ 3/);
    // Hold the second file past the success notification's lifetime.
    await page.waitForTimeout(1800);
    assert.match(await trigger.innerText(), /1 \/ 3/);
    await openPanel(page);
    assert.equal(await region.locator('[data-status]').count(), 2);
    await page.getByTestId('finish').click();
    await openPanel(page);
    await region.getByRole('button', {name: '다시 시도 retry.png'}).waitFor();
    assert.match(await trigger.innerText(), /2 \/ 3/);
    await page.waitForTimeout(1800);
    assert.match(await trigger.innerText(), /2 \/ 3/);
    await region.getByRole('button', {name: '다시 시도 retry.png'}).click();
    await editor.locator('img[alt="retry.png"]').waitFor();
    assert.match(await trigger.innerText(), /업로드 완료 3 \/ 3/);
    await choose('second.png', 'processing.png');
    await editor.locator('img[alt="second.png"]').waitFor();
    assert.match(await trigger.innerText(), /서버 처리 중 1 \/ 2/);
    await page.getByTestId('finish').click();
    await trigger.waitFor({state: 'detached'});

    await editor.focus();
    await page.locator('.tiptap-editor-file-input').setInputFiles(['first.txt', 'second.txt', 'third.txt'].map((name) =>
      ({...image(name), mimeType: 'text/plain'})));
    await trigger.focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    assert.equal(await focus(), '제외 first.txt');
    await page.keyboard.press('Enter');
    assert.equal(await focus(), '제외 second.txt');
    await page.keyboard.press('Tab');
    assert.equal(await focus(), '제외 third.txt');
    await page.keyboard.press('Enter');
    assert.equal(await focus(), '제외 second.txt');
    await page.keyboard.press('Enter');
    await trigger.waitFor({state: 'detached'});
    assert.ok(await editor.evaluate((el) => el === document.activeElement));

    await choose('late.png', 'processing.png');
    await trigger.focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    assert.equal(await focus(), '업로드 취소 late.png');
    await page.getByTestId('finish').evaluate((button) => button.click());
    await region.locator('[data-status="uploading"]').filter({hasText: 'processing.png'}).waitFor();
    assert.equal(await focus(), '업로드 취소 processing.png');
    await page.keyboard.press('Escape');
    assert.ok(await trigger.evaluate((el) => el === document.activeElement));

    await page.goto(new URL('editor-lifecycle.html?uploads&limit=12', url).href);
    await editor.locator('p').first().click();
    const initial = await content.boundingBox();
    await choose('late.png', 'other.png', 'permanent.png');
    assert.equal(await region.count(), 0);
    assert.deepEqual(await content.boundingBox(), initial);
    await trigger.click();
    await region.waitFor();
    assert.deepEqual(await content.boundingBox(), initial);
    assert.deepEqual(await region.locator('.tiptap-editor-upload-status-text').allTextContents(), ['업로드 중', '대기 중', '대기 중']);
    assert.equal(await region.getByRole('progressbar').getAttribute('aria-valuenow'), null);
    assert.ok(await editor.evaluate((el) => el === document.activeElement));
    const bottom = await trigger.boundingBox();
    assert.ok(bottom.y > initial.y + initial.height - 70 && bottom.x > initial.width / 2);
    await page.keyboard.press('Escape');
    await region.waitFor({state: 'hidden'});
    assert.ok(await editor.evaluate((el) => el === document.activeElement));

    await trigger.focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    assert.equal(await focus(), '업로드 취소 late.png');
    await page.keyboard.press('Tab');
    assert.equal(await focus(), '업로드 취소 other.png');
    await page.keyboard.press('Space');
    assert.equal(await region.locator('[data-status]').count(), 2);
    assert.equal(await focus(), '업로드 취소 permanent.png');
    await page.keyboard.press('Escape');
    assert.ok(await trigger.evaluate((el) => el === document.activeElement));
    await trigger.click();
    await editor.locator('p').last().click();
    await region.waitFor({state: 'hidden'});

    const finish = () => page.getByTestId('finish').click();
    await finish();
    assert.match(await trigger.innerText(), /업로드 실패 1/);
    await choose('retry.png', 'transfer.png', 'waiting.png');
    await openPanel(page);
    assert.equal(await region.getByRole('progressbar').getAttribute('aria-valuenow'), '37');
    assert.match(await region.innerText(), /업로드 중 37%/);
    assert.deepEqual(await content.boundingBox(), initial);

    const theme = page.locator('.tiptap-editor-root');
    for (const mode of ['dark', 'light']) {
      if (await theme.getAttribute('data-theme') !== mode) {
        await page.getByTitle((mode === 'dark' ? '다크' : '라이트') + ' 테마로 전환').click();
        await openPanel(page);
      }
      await page.locator('.tiptap-editor-root[data-theme="' + mode + '"]').waitFor();
      const contrast = await region.evaluate((list) => {
        const luminance = (color) => color.match(/[\d.]+/g).slice(0, 3)
          .map((n) => Number(n) / 255).map((n) => n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4)
          .reduce((sum, n, i) => sum + n * [0.2126, 0.7152, 0.0722][i], 0);
        const bg = luminance(getComputedStyle(list).backgroundColor);
        return [...list.querySelectorAll('.tiptap-editor-upload-status-text, button')].map((el) => {
          const fg = luminance(getComputedStyle(el).color);
          return (Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05);
        });
      });
      assert.ok(contrast.every((n) => n >= 4.5), JSON.stringify({mode, contrast}));
      if (artifactDir) await theme.screenshot({path: artifactDir + '/uploads-' + mode + '.png'});
    }

    await region.getByRole('button', {name: '다시 시도 retry.png'}).focus();
    await page.keyboard.press('Enter');
    assert.equal(await focus(), '업로드 취소 transfer.png');
    await finish();
    await editor.locator('img[alt="retry.png"]').waitFor();
    await choose('processing.png', ...Array.from({length: 10}, (_, i) => 'wide-'.repeat(18) + i + '.png'));
    await openPanel(page);
    assert.match(await region.innerText(), /서버 처리 중/);
    assert.doesNotMatch(await region.innerText(), /100%/);
    // A host may clip its editor. Keep the first failed file reachable above a long queue.
    await theme.evaluate((root) => {
      root.style.height = '240px';
      root.style.overflow = 'clip';
    });
    const firstError = region.getByRole('button', {name: '제외 permanent.png'});
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.ok((await region.boundingBox()).y >= (await content.boundingBox()).y);
    const queued = region.getByRole('button', {name: /^업로드 취소 wide-/});
    await queued.last().click();
    assert.equal(await queued.count(), 9);
    await firstError.click({trial: true});
    if (artifactDir) await theme.screenshot({path: artifactDir + '/uploads-short.png'});
    await theme.evaluate((root) => {
      root.style.height = '530px';
      root.style.overflow = '';
    });
    await page.setViewportSize({width: 340, height: 720});
    assert.ok(await region.evaluate((el) => el.scrollHeight > el.clientHeight && el.scrollWidth <= el.clientWidth));
    if (artifactDir) await theme.screenshot({path: artifactDir + '/uploads-narrow.png'});
    await finish();
    await openPanel(page);
    await region.locator('[data-status="uploading"]').waitFor({state: 'detached'});
    assert.match(await trigger.innerText(), /14 \/ 15/);
    assert.equal(await region.locator('[data-status]').count(), 1);
    await editor.focus();
    await trigger.focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    assert.equal(await focus(), '제외 permanent.png');
    await page.keyboard.press('Enter');
    await trigger.waitFor({state: 'detached'});
    assert.ok(await editor.evaluate((el) => el === document.activeElement));

    await choose('last.png');
    await trigger.focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    assert.equal(await focus(), '알림 닫기 last.png');
    await trigger.waitFor({state: 'detached'});
    assert.ok(await editor.evaluate((el) => el === document.activeElement));

    // With automatic height the page scrolls while the status stays in reach.
    await theme.evaluate((root) => root.style.height = 'auto');
    await editor.evaluate(({editor}) => editor.commands.setContent('<p>Example</p>'.repeat(60)));
    const tall = await content.boundingBox();
    await choose('late.png', 'retry-again.png');
    assert.deepEqual(await content.boundingBox(), tall);
    for (const y of [0, 500]) {
      await page.evaluate((y) => window.scrollTo(0, y), y);
      const box = await trigger.boundingBox();
      assert.ok(box.y > 600 && box.y + box.height <= 720, JSON.stringify(box));
    }
    await openPanel(page);
    await region.getByRole('button', {name: '업로드 취소 late.png'}).click();
    await region.getByRole('button', {name: '제외 retry-again.png'}).click();
    await trigger.waitFor({state: 'detached'});
  } finally {
    await page.close();
  }
}

export async function smokeRapidCaret(browser, url) {
  const page = await browser.newPage({viewport: {width: 1050, height: 710}});
  const editor = page.locator('.ProseMirror');
  const paragraphs = ['AAA 여기는 첫 문단입니다', 'BBB 여기는 다음 문단입니다', 'CCC 여기는 끝 문단입니다'];
  const img = '<img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7">';
  try {
    await page.goto(new URL('editor-lifecycle.html?uploads&limit=10', url).href);
    for (const mode of ['plain', 'preloaded', 'upload']) {
      const html = paragraphs.map((text) => '<p>' + text + '</p>' + (mode === 'preloaded' ? img.repeat(10) : '')).join('');
      await editor.evaluate((el, html) => el.editor.commands.setContent(html), html);
      await page.getByLabel('Outside').focus();
      const expected = [];
      for (const text of paragraphs) {
        await editor.locator('p').filter({hasText: text}).click();
        await page.keyboard.press('Home');
        for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
        const caret = await page.evaluate(() => {
          const {focusNode, focusOffset} = getSelection();
          return [focusNode.textContent, focusOffset];
        });
        assert.deepEqual(caret, [text, 4], mode + ' before opening the file picker');
        if (mode !== 'upload') continue;
        const names = Array.from({length: 10}, (_, i) => text.slice(0, 3) + i + '.png');
        const chooser = page.waitForEvent('filechooser');
        await page.getByRole('button', {name: '이미지 추가'}).click();
        await (await chooser).setFiles(names.map(image));
        await editor.locator('img[alt="' + names.at(-1) + '"]').waitFor();
        expected.push(text.slice(0, 4), ...names, text.slice(4));
      }
      if (mode === 'upload') assert.deepEqual(await blocks(editor), expected);
    }
    await editor.locator('p').first().click();
    await page.keyboard.press('End');
    await page.keyboard.press('Shift+Home');
    assert.equal(await page.evaluate(() => getSelection().toString()), 'AAA ');
  } finally {
    await page.close();
  }
}
