import assert from 'node:assert/strict';

const languages = ['java', 'javascript', 'typescript', 'python', 'cpp', 'bash', 'html', 'css', 'json', 'sql', 'markdown', 'plaintext'];

export async function smokeShowcase(browser, url, artifactDir) {
  const page = await browser.newPage({viewport: {width: 1100, height: 850}});
  try {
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
    if (artifactDir) await javaBlock.screenshot({path: artifactDir + '/showcase-java-dark.png'});

    await page.getByRole('button', {name: 'Read only', exact: true}).click();
    await editor.and(page.locator('[contenteditable="false"]')).waitFor();
    assert.equal(await javaBlock.getByRole('button', {name: 'Copy', exact: true}).isEnabled(), true);
    await page.getByRole('button', {name: 'View only', exact: true}).click();
    await page.getByRole('toolbar').waitFor({state: 'detached'});
    await page.getByRole('button', {name: 'Edit', exact: true}).click();
    await editor.and(page.locator('[contenteditable="true"]')).waitFor();

    await page.setViewportSize({width: 320, height: 750});
    await page.getByLabel('Editor language').selectOption('ko');
    await page.getByRole('toolbar', {name: '텍스트 편집 도구'}).waitFor();
    const {width, scrollWidth} = await page.locator('html').evaluate((node) => ({width: node.clientWidth, scrollWidth: node.scrollWidth}));
    assert.ok(scrollWidth <= width, `showcase overflows the page: ${scrollWidth} > ${width}`);
    if (artifactDir) await javaBlock.screenshot({path: artifactDir + '/showcase-java-320.png'});

    await page.getByRole('button', {name: 'New document'}).click();
    await editor.getByRole('heading', {name: 'Full editor sample'}).waitFor({state: 'detached'});
    await page.getByRole('button', {name: 'View only', exact: true}).click();
    const placeholder = page.locator('.tiptap-editor-placeholder');
    const themeToggle = page.locator('.tiptap-editor-theme-toggle');
    await placeholder.waitFor();
    const placeholderBox = await placeholder.boundingBox();
    const toggleBox = await themeToggle.boundingBox();
    assert.ok(placeholderBox && toggleBox && toggleBox.y + toggleBox.height < placeholderBox.y,
      'view-only theme toggle overlaps the empty-state placeholder');
    await page.getByRole('button', {name: 'Edit', exact: true}).click();
    await load.click();
    await editor.getByRole('heading', {name: 'Full editor sample'}).waitFor();
    assert.equal(await editor.locator('code.language-java').count(), 1);
  } finally {
    await page.close();
  }
}
