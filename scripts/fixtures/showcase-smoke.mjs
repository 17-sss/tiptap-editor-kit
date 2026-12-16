import assert from 'node:assert/strict';

const languages = ['java', 'javascript', 'typescript', 'python', 'cpp', 'bash', 'html', 'css', 'json', 'sql', 'markdown', 'plaintext'];

export async function smokeShowcase(browser, url, artifactDir) {
  const page = await browser.newPage({viewport: {width: 1100, height: 850}});
  try {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], {origin: new URL(url).origin});
    await page.goto(new URL('editor-showcase.html', url).href);
    const editor = page.locator('.ProseMirror');
    const load = page.getByRole('button', {name: 'Load full sample'});
    await editor.getByRole('heading', {name: 'Release notes'}).waitFor();
    await load.click();
    await editor.getByRole('heading', {name: 'Full editor sample'}).waitFor();
    assert.equal(await editor.locator('h1,h2,h3,h4,h5,h6').evaluateAll((nodes) => new Set(nodes.map((node) => node.tagName)).size), 6);
    assert.equal(await editor.locator('strong,em,u,s,mark,sub,sup').evaluateAll((nodes) => new Set(nodes.map((node) => node.tagName)).size), 7);
    assert.equal(await editor.locator('td[colspan="2"]').textContent(), 'Merged cells');
    assert.equal(await editor.getByRole('checkbox', {checked: true}).count(), 1);
    assert.equal(await editor.getByRole('checkbox', {checked: false}).count(), 1);
    assert.equal(await editor.locator('[data-tiptap-custom-node="callout"]').count(), 1);
    await editor.locator('[data-type="inline-math"] math').waitFor();
    await editor.locator('[data-type="block-math"] math').waitFor();
    for (const name of ['Inline editor screenshot', 'Resizable editor screenshot']) {
      const image = editor.getByRole('img', {name});
      await image.waitFor();
      assert.ok(await image.evaluate(async (element) => {
        await element.decode();
        return element.naturalWidth > 0;
      }));
    }

    for (const language of languages) {
      const code = editor.locator(`code.language-${language}`);
      assert.equal(await code.count(), 1, language);
      assert.equal((await code.locator('[class*="hljs-"]').count()) > 0, language !== 'plaintext', language);
    }
    await editor.locator('.tiptap-mermaid-preview svg').getByText('Publish').waitFor();
    await page.getByTitle('Switch to dark theme').click();
    await page.getByTitle('Switch to light theme').waitFor();
    const javaBlock = editor.locator('pre[data-language="java"]');
    const javaCopy = javaBlock.getByRole('button', {name: 'Copy code', exact: true});
    const assertCompactCode = async () => {
      const layout = await javaBlock.evaluate((element) => {
        const block = element.getBoundingClientRect();
        const copy = element.querySelector('.tiptap-code-copy-button').getBoundingClientRect();
        const range = document.createRange();
        const text = document.createTreeWalker(element.querySelector('code'), NodeFilter.SHOW_TEXT);
        const lines = [];
        for (let node = text.nextNode(); node; node = text.nextNode()) {
          range.selectNodeContents(node);
          lines.push(...range.getClientRects());
        }
        return {
          compact: Math.min(...lines.map((line) => line.top)) - block.top < 20 && copy.top - block.top < 20,
          fits: copy.right <= block.right && lines.every((line) => line.right <= block.right),
          noOverlap: lines.every((line) => line.right <= copy.left || line.top >= copy.bottom || line.bottom <= copy.top),
          usesWidthBelowButton: lines.some((line) => line.top >= copy.bottom && line.right > copy.left),
        };
      });
      assert.ok(layout.compact && layout.fits && layout.noOverlap,
        'view-only code and copy control should start on the same row without overlap');
      if (page.viewportSize().width === 320) assert.ok(layout.usesWidthBelowButton);
    };
    const mermaid = editor.locator('.tiptap-mermaid-block');
    const preview = mermaid.locator('.tiptap-mermaid-preview-panel');
    const source = mermaid.locator('.tiptap-mermaid-source');
    const languagePicker = editor.getByRole('button', {name: 'Code language'});
    const mermaidDisplay = page.getByRole('combobox', {name: 'Mermaid display', exact: true});
    const mermaidHeader = mermaid.locator('.tiptap-mermaid-header');
    const assertHeaderlessMermaid = async (copyButton) => {
      await mermaidHeader.waitFor({state: 'detached'});
      await preview.locator('svg').waitFor({state: 'visible'});
      await source.waitFor({state: 'hidden'});
      const block = await mermaid.boundingBox();
      const diagram = await preview.boundingBox();
      const copy = await copyButton.boundingBox();
      assert.ok(block && diagram && copy && Math.abs(diagram.y - copy.y) <= 1 && copy.y - block.y < 20 &&
        diagram.x + diagram.width <= copy.x && copy.x + copy.width <= block.x + block.width,
        'headerless Mermaid should have only the diagram and copy button side by side');
    };
    const assertMermaidPreviewOnly = async () => {
      await mermaidHeader.waitFor({state: 'detached'});
      await mermaid.locator('.tiptap-mermaid-copy-button').waitFor({state: 'detached'});
      await preview.locator('svg').waitFor({state: 'visible'});
      await source.waitFor({state: 'hidden'});
      const block = await mermaid.boundingBox();
      const diagram = await preview.boundingBox();
      assert.ok(block && diagram && block.width - diagram.width <= 2 && diagram.y - block.y <= 1,
        'the Mermaid preview should use the full block without reserving room for controls');
    };
    const snapshot = () => editor.evaluate(({editor}) => [editor.getHTML(), editor.getJSON(), editor.getMarkdown()]);
    const originalDocument = await snapshot();
    if (artifactDir) await javaBlock.screenshot({path: artifactDir + '/showcase-java-dark.png'});

    await page.getByRole('button', {name: 'Read only', exact: true}).click();
    await editor.and(page.locator('[contenteditable="false"]')).waitFor();
    assert.equal(await javaCopy.isEnabled(), true);
    assert.ok(await javaBlock.getByRole('button', {name: 'Code language'}).isDisabled());
    await source.waitFor({state: 'visible'});
    await page.getByRole('button', {name: 'View only', exact: true}).click();
    await page.getByRole('toolbar').waitFor({state: 'detached'});
    assert.equal(await mermaidDisplay.inputValue(), 'interactive');
    assert.equal(await languagePicker.count(), 0);
    assert.ok(await javaBlock.locator('.hljs-keyword').first().isVisible());
    await assertCompactCode();
    if (artifactDir) await javaBlock.screenshot({path: artifactDir + '/showcase-code-view-desktop.png'});
    assert.equal(await javaCopy.getAttribute('title'), 'Copy code');
    assert.equal(await javaCopy.textContent(), '');
    const buttonBox = await javaCopy.boundingBox();
    assert.ok(buttonBox && buttonBox.width === buttonBox.height && buttonBox.width <= 32);
    const idleIcon = await javaCopy.locator('svg').innerHTML();
    await javaCopy.press('Enter');
    await javaBlock.getByRole('status').filter({hasText: /^Copied$/}).waitFor();
    assert.notEqual(await javaCopy.locator('svg').innerHTML(), idleIcon);
    const checkedBox = await javaCopy.boundingBox();
    assert.ok(checkedBox && checkedBox.width === buttonBox.width && checkedBox.height === buttonBox.height);
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), await javaBlock.locator('code').textContent());

    const viewSelect = mermaid.getByRole('combobox', {name: 'Mermaid view mode'});
    assert.equal(await viewSelect.inputValue(), 'preview');
    await preview.locator('svg').waitFor({state: 'visible'});
    await source.waitFor({state: 'hidden'});
    const copySource = mermaid.getByRole('button', {name: 'Copy source', exact: true});
    assert.equal(await copySource.getAttribute('title'), 'Copy source');
    assert.equal(await copySource.textContent(), '');
    assert.equal((await copySource.boundingBox()).width, buttonBox.width);
    await copySource.click();
    await mermaid.getByRole('status').filter({hasText: /^Copied$/}).waitFor();
    assert.equal((await copySource.boundingBox()).width, buttonBox.width);
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), await source.locator('code').textContent());

    await viewSelect.focus();
    await viewSelect.press('ArrowUp');
    assert.equal(await viewSelect.inputValue(), 'code');
    await source.waitFor({state: 'visible'});
    await preview.waitFor({state: 'hidden'});
    await viewSelect.selectOption('split');
    await preview.waitFor({state: 'visible'});
    const previewWide = await preview.boundingBox();
    const sourceWide = await source.boundingBox();
    assert.ok(previewWide && sourceWide && previewWide.y + previewWide.height <= sourceWide.y &&
      previewWide.x === sourceWide.x && previewWide.width === sourceWide.width,
      'wide Mermaid preview and source should stack at full width');
    if (artifactDir) await mermaid.screenshot({path: artifactDir + '/showcase-mermaid-both-desktop.png'});
    await mermaidDisplay.selectOption('preview-only');
    await assertMermaidPreviewOnly();
    assert.ok(await javaCopy.isVisible());
    assert.deepEqual(await snapshot(), originalDocument, 'preview-only changed the document');
    if (artifactDir) await mermaid.screenshot({path: artifactDir + '/showcase-mermaid-preview-only.png'});
    await mermaidDisplay.selectOption('interactive');
    assert.equal(await viewSelect.inputValue(), 'split');
    await source.waitFor({state: 'visible'});
    await mermaidDisplay.selectOption('preview-with-copy');
    await assertHeaderlessMermaid(copySource);
    if (artifactDir) await mermaid.screenshot({path: artifactDir + '/showcase-mermaid-no-header.png'});
    await page.evaluate(() => navigator.clipboard.writeText(''));
    await copySource.click();
    await mermaid.getByRole('status').filter({hasText: /^Copied$/}).waitFor();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), await source.locator('code').textContent());
    await mermaidDisplay.selectOption('interactive');
    assert.equal(await viewSelect.inputValue(), 'split');
    await source.waitFor({state: 'visible'});
    await mermaidDisplay.selectOption('preview-only');
    assert.deepEqual(await snapshot(), originalDocument, 'Mermaid view changes modified serialized content');
    await page.getByRole('button', {name: 'Read only', exact: true}).click();
    assert.ok(await mermaidDisplay.isDisabled());
    await mermaidHeader.getByRole('button', {name: 'Copy Mermaid source'}).waitFor();
    await source.waitFor({state: 'visible'});
    await page.getByRole('button', {name: 'Edit', exact: true}).click();
    await editor.and(page.locator('[contenteditable="true"]')).waitFor();
    assert.ok(await javaBlock.getByRole('button', {name: 'Code language'}).isEnabled());
    await viewSelect.waitFor({state: 'detached'});
    assert.ok(await mermaidHeader.getByRole('button', {name: 'Code language'}).isEnabled());
    const sourceEditable = await source.boundingBox();
    const previewEditable = await preview.boundingBox();
    assert.ok(sourceEditable && previewEditable && previewEditable.y + previewEditable.height <= sourceEditable.y,
      'editing no longer shows Mermaid preview above its editable source');

    await page.setViewportSize({width: 320, height: 750});
    await page.getByLabel('Editor language').selectOption('ko');
    await page.getByRole('toolbar', {name: '텍스트 편집 도구'}).waitFor();
    const {width, scrollWidth} = await page.locator('html').evaluate((node) => ({width: node.clientWidth, scrollWidth: node.scrollWidth}));
    assert.ok(scrollWidth <= width, `showcase overflows the page: ${scrollWidth} > ${width}`);
    if (artifactDir) await javaBlock.screenshot({path: artifactDir + '/showcase-java-320.png'});

    await page.getByRole('button', {name: 'View only', exact: true}).click();
    await assertCompactCode();
    if (artifactDir) await javaBlock.screenshot({path: artifactDir + '/showcase-code-view-320.png'});
    await assertMermaidPreviewOnly();
    assert.deepEqual(await snapshot(), originalDocument, 'preview-only changed the document at 320px');
    if (artifactDir) await mermaid.screenshot({path: artifactDir + '/showcase-mermaid-preview-only-320.png'});
    await mermaidDisplay.selectOption('preview-with-copy');
    const mobileCopySource = mermaid.getByRole('button', {name: '원문 복사', exact: true});
    await assertHeaderlessMermaid(mobileCopySource);
    assert.equal(await mobileCopySource.getAttribute('title'), '원문 복사');
    if (artifactDir) await mermaid.screenshot({path: artifactDir + '/showcase-mermaid-no-header-320.png'});
    await mermaidDisplay.selectOption('interactive');
    const mobileViewSelect = mermaid.getByRole('combobox', {name: 'Mermaid 표시 방식'});
    await mobileViewSelect.selectOption({label: '둘 다'});
    const previewNarrow = await preview.boundingBox();
    const sourceNarrow = await source.boundingBox();
    const selectNarrow = await mobileViewSelect.boundingBox();
    const controlsNarrow = await mobileCopySource.boundingBox();
    assert.ok(previewNarrow && sourceNarrow && selectNarrow && controlsNarrow &&
      previewNarrow.y + previewNarrow.height <= sourceNarrow.y &&
      sourceNarrow.x + sourceNarrow.width <= 320 && controlsNarrow.x + controlsNarrow.width <= 320 &&
      selectNarrow.x + selectNarrow.width <= controlsNarrow.x &&
      Math.abs(selectNarrow.y + selectNarrow.height / 2 - controlsNarrow.y - controlsNarrow.height / 2) <= 1,
      '320px Mermaid panels or controls overflow');
    if (artifactDir) await mermaid.screenshot({path: artifactDir + '/showcase-mermaid-both-320.png'});
    assert.deepEqual(await snapshot(), originalDocument);

    await page.getByRole('button', {name: 'New document'}).click();
    await editor.getByRole('heading', {name: 'Full editor sample'}).waitFor({state: 'detached'});
    const placeholder = editor.locator(':scope > p').first();
    const themeToggle = page.locator('.tiptap-editor-theme-toggle');
    await placeholder.waitFor();
    assert.notEqual(await placeholder.evaluate((el) => getComputedStyle(el, '::before').content), 'none');
    const placeholderBox = await placeholder.boundingBox();
    const toggleBox = await themeToggle.boundingBox();
    assert.ok(placeholderBox && toggleBox && toggleBox.y + toggleBox.height < placeholderBox.y,
      'view-only theme toggle overlaps the empty-state placeholder');
    await page.getByRole('button', {name: 'Edit', exact: true}).click();
    await load.click();
    await editor.getByRole('heading', {name: 'Full editor sample'}).waitFor();
    assert.equal(await editor.locator('code.language-java').count(), 1);

    const setDiagram = (text) => editor.evaluate(({editor}, text) => editor.commands.setContent({
      type: 'doc', content: [{type: 'codeBlock', attrs: {language: 'mermaid'}, content: [{type: 'text', text}]}],
    }), text);
    for (const label of ['DraftA', 'DraftB']) {
      await setDiagram('flowchart LR\n' + label + ' -->');
      await mermaid.locator('.tiptap-mermaid-error').filter({hasText: label}).waitFor();
    }
    await setDiagram('flowchart LR\nA --> Restored');
    await preview.locator('svg').getByText('Restored', {exact: true}).waitFor();
    assert.equal(await page.locator('svg[id^="tiptap-mermaid-"]').evaluateAll((diagrams) =>
      diagrams.filter((diagram) => !diagram.closest('.tiptap-editor-root')).length), 0,
    'failed Mermaid previews left diagrams in the host page');
  } finally {
    await page.close();
  }
}
