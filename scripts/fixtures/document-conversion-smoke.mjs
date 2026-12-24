import assert from 'node:assert/strict';

export async function smokeDocumentConversion(browser, baseUrl) {
  const context = await browser.newContext({viewport: {width: 1280, height: 900}});
  const page = await context.newPage();
  page.setDefaultTimeout(10000);

  try {
    // 1. Headless (unmounted) conversions and temporary resource cleanup after unmounting any TiptapEditor.
    await page.goto(new URL('markdown-editor.html', baseUrl).href);
    await page.locator('.ProseMirror').waitFor();
    const headlessResult = await page.evaluate(async () => {
      const EditorCtor = document.querySelector('.ProseMirror').editor.constructor;
      const {markdownToDocument, jsonToMarkdown} = await import('/src/components/TiptapEditor/index.ts');

      // Remove mounted editor from DOM to prove conversions need no mounted UI.
      const rootEl = document.getElementById('root');
      if (rootEl) rootEl.innerHTML = '';
      const initialBodyChildren = document.body.childElementCount;

      let destroyCalls = 0;
      const originalDestroy = EditorCtor.prototype.destroy;
      EditorCtor.prototype.destroy = function (...args) {
        destroyCalls += 1;
        return originalDestroy.apply(this, args);
      };

      try {
        const sampleMarkdown = [
          '# Conversion heading',
          '',
          'Paragraph with **bold**, `code`, and $x^2$.',
          '',
          '<details open>',
          '<summary>Summary **title**</summary>',
          '',
          'Nested body line.',
          '',
          '</details>',
          '',
          '```yaml',
          'service: editor',
          '```',
        ].join('\n');

        const doc = markdownToDocument(sampleMarkdown);
        const docJson = doc.toJSON();
        const markdownFromString = jsonToMarkdown(JSON.stringify(docJson));
        const markdownFromObject = jsonToMarkdown(docJson);
        const roundTripDoc = markdownToDocument(markdownFromString).toJSON();

        const errors = [];
        for (const [label, fn] of [
          ['invalid-json', () => jsonToMarkdown('{not-json')],
          ['non-doc-json', () => jsonToMarkdown(JSON.stringify({type: 'paragraph'}))],
          ['bad-json-type', () => jsonToMarkdown(null)],
          ['bad-md-type', () => markdownToDocument(123)],
        ]) {
          try {
            fn();
            errors.push([label, 'did-not-throw']);
          } catch (err) {
            errors.push([label, err instanceof Error ? err.name : typeof err]);
          }
        }

        return {
          docType: doc.type.name,
          docJson,
          roundTripDoc,
          markdownMatches: markdownFromString === markdownFromObject,
          hasYaml: markdownFromString.includes('```yaml'),
          hasDetails: markdownFromString.includes('<details open>'),
          errors,
          destroyCalls,
          bodyChildrenUnchanged: document.body.childElementCount === initialBodyChildren,
          rootRemainsEmpty: rootEl?.innerHTML === '',
        };
      } finally {
        EditorCtor.prototype.destroy = originalDestroy;
      }
    });

    assert.equal(headlessResult.docType, 'doc');
    assert.deepEqual(headlessResult.roundTripDoc, headlessResult.docJson);
    assert.equal(headlessResult.markdownMatches, true);
    assert.equal(headlessResult.hasYaml, true);
    assert.equal(headlessResult.hasDetails, true);
    assert.equal(headlessResult.bodyChildrenUnchanged, true, 'conversion left stray elements in document.body');
    assert.equal(headlessResult.rootRemainsEmpty, true, 'conversion mounted into #root');
    // 4 successful calls (2 markdownToDocument + 2 jsonToMarkdown) + 2 schema-parsing errors that instantiated an Editor.
    assert.equal(headlessResult.destroyCalls, 6, `expected 6 destroyed temporary editors, got ${headlessResult.destroyCalls}`);
    assert.deepEqual(headlessResult.errors, [
      ['invalid-json', 'SyntaxError'],
      ['non-doc-json', 'Error'],
      ['bad-json-type', 'TypeError'],
      ['bad-md-type', 'TypeError'],
    ]);

    // 2. importMarkdown on a mounted editor: single Undo step, preserves prior history, protects on failure,
    //    and cancels in-flight / late-resolving image uploads.
    await page.goto(baseUrl);
    const editor = page.locator('.ProseMirror');
    await editor.waitFor();

    // Make two distinct edits to create prior undo history.
    const initialParagraph = editor.locator('p', {hasText: 'Initial paragraph'}).first();
    await initialParagraph.click();
    await page.keyboard.press('End');
    await page.keyboard.insertText(' step-one');
    await editor.evaluate(({editor: instance}) => instance.commands.closeHistoryGroup());
    await page.keyboard.insertText(' step-two');
    await editor.evaluate(({editor: instance}) => instance.commands.closeHistoryGroup());

    const beforeImportHtml = await editor.evaluate(({editor: instance}) => instance.getHTML());
    assert.ok(beforeImportHtml.includes('Initial paragraph step-one step-two'));

    // Start a slow image upload (main.tsx uses 800ms interval for filenames containing "cancel").
    const imageInput = page.locator('.tiptap-editor-file-input');
    await imageInput.setInputFiles({
      name: 'cancel-before-import.png',
      mimeType: 'image/png',
      buffer: Buffer.from([137, 80, 78, 71]),
    });
    const uploadTrigger = page.locator('.tiptap-editor-upload-trigger');
    await uploadTrigger.waitFor({state: 'visible'});

    // Failed import must preserve current document, history, and in-flight upload.
    const failureState = await editor.evaluate(async ({editor: instance}) => {
      const {importMarkdown} = await import('/src/components/TiptapEditor/index.ts');
      let threwTypeError = false;
      try {
        importMarkdown(instance, null);
      } catch (err) {
        threwTypeError = err instanceof TypeError;
      }

      // Simulate a parser error during importMarkdown.
      const originalParse = instance.markdown.parse;
      let threwParseError = false;
      instance.markdown.parse = () => {
        throw new Error('Simulated parse failure');
      };
      try {
        importMarkdown(instance, '# Should not apply');
      } catch (err) {
        threwParseError = err instanceof Error && err.message === 'Simulated parse failure';
      } finally {
        instance.markdown.parse = originalParse;
      }

      return {
        threwTypeError,
        threwParseError,
        html: instance.getHTML(),
        canUndo: instance.can().undo(),
      };
    });
    assert.equal(failureState.threwTypeError, true);
    assert.equal(failureState.threwParseError, true);
    assert.equal(failureState.html, beforeImportHtml);
    assert.equal(failureState.canUndo, true);
    assert.equal(await uploadTrigger.isVisible(), true, 'failed import must not cancel active upload');

    // Successful importMarkdown replaces the document and aborts the in-flight upload.
    await editor.evaluate(async ({editor: instance}) => {
      const {importMarkdown} = await import('/src/components/TiptapEditor/index.ts');
      importMarkdown(instance, '# Imported heading\n\nFresh **Markdown** body.');
    });

    await editor.getByRole('heading', {name: 'Imported heading'}).waitFor();
    await uploadTrigger.waitFor({state: 'detached'});
    await page.waitForFunction(() =>
      document.querySelector('[data-testid="upload-events"]')?.textContent?.includes('cancel:cancel-before-import.png'),
    );

    // Wait longer than the upload interval to ensure no late completion leaks an image into the imported document.
    await page.waitForTimeout(1000);
    assert.equal(await editor.locator('img[alt="cancel-before-import.png"]').count(), 0);

    // Single Undo restores the pre-import document.
    await page.keyboard.press('ControlOrMeta+z');
    assert.equal(
      await editor.evaluate(({editor: instance}) => instance.getHTML()),
      beforeImportHtml,
      'a single Undo must restore the document before importMarkdown',
    );

    // Additional Undos walk through earlier editing history.
    await page.keyboard.press('ControlOrMeta+z');
    const afterSecondUndo = await editor.evaluate(({editor: instance}) => instance.getHTML());
    assert.ok(afterSecondUndo.includes('Initial paragraph step-one'));
    assert.ok(!afterSecondUndo.includes('step-two'));

    // Redo steps back forward into the imported document.
    await page.keyboard.press('ControlOrMeta+Shift+z');
    await page.keyboard.press('ControlOrMeta+Shift+z');
    await editor.getByRole('heading', {name: 'Imported heading'}).waitFor();
    assert.equal(await editor.locator('strong', {hasText: 'Markdown'}).count(), 1);

    // Destroyed editor guard.
    const destroyedCheck = await page.evaluate(async () => {
      const EditorCtor = document.querySelector('.ProseMirror').editor.constructor;
      const {tiptapEditorExtensions} = await import('/src/components/TiptapEditor/index.hooks.ts');
      const {importMarkdown} = await import('/src/components/TiptapEditor/index.ts');
      const temp = new EditorCtor({element: null, extensions: tiptapEditorExtensions});
      temp.destroy();
      try {
        importMarkdown(temp, '# Fail');
        return false;
      } catch (err) {
        return err instanceof Error && /destroyed/i.test(err.message);
      }
    });
    assert.equal(destroyedCheck, true);

    // 3. Late-resolving upload (ignores AbortSignal) must not leak an image into the imported document.
    await page.goto(new URL('editor-lifecycle.html?uploads', baseUrl).href);
    const lateEditor = page.locator('.ProseMirror');
    await lateEditor.waitFor();
    await lateEditor.locator('p', {hasText: '여기'}).click();
    await page.locator('.tiptap-editor-file-input').setInputFiles({
      name: 'late.png',
      mimeType: 'image/png',
      buffer: Buffer.from([137, 80, 78, 71]),
    });
    const finishUploadButton = page.getByRole('button', {name: 'Finish upload'});
    await finishUploadButton.waitFor();

    await lateEditor.evaluate(async ({editor: instance}) => {
      const {importMarkdown} = await import('/src/components/TiptapEditor/index.ts');
      importMarkdown(instance, '# Clean target\n\nNo stale image here.');
    });
    await lateEditor.getByRole('heading', {name: 'Clean target'}).waitFor();

    // Force the aborted upload promise to resolve late.
    await finishUploadButton.click();
    await page.waitForTimeout(150);
    assert.equal(await lateEditor.locator('img[alt="late.png"]').count(), 0);
    assert.equal(await lateEditor.getByText('No stale image here.', {exact: true}).count(), 1);
  } finally {
    await context.close();
  }
}
