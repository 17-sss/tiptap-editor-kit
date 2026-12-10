import assert from 'node:assert/strict';

const source = [
  '```html\n<article id="intro">Hello</article>\n```',
  '```json\n{"name":"Ada","active":true}\n```',
  '~~~markdown\n# Title\n\n`code`\n~~~',
  '```sql\nSELECT name FROM users WHERE id = 42;\n```',
  '```text\n{"name":"Ada"}\n```',
].join('\n\n');

const colors = {
  dark: ['rgb(13, 17, 23)', 'rgb(201, 209, 217)', 'rgb(121, 192, 255)', 'rgb(139, 148, 158)'],
  light: ['rgb(255, 255, 255)', 'rgb(36, 41, 46)', 'rgb(0, 92, 197)', 'rgb(106, 115, 125)'],
};

export async function smokeCodeTheme(browser, url, artifactDir) {
  const page = await browser.newPage({viewport: {width: 960, height: 900}});
  try {
    await page.goto(new URL('markdown-editor.html', url).href);
    await page.getByRole('textbox', {name: 'Markdown source'}).fill(source);
    await page.getByRole('button', {name: 'Load Markdown string'}).click();

    const root = page.locator('.tiptap-editor-root');
    const editor = root.locator('.ProseMirror');
    const json = editor.locator('code.language-json');
    const markdown = editor.locator('code.language-markdown');
    const plain = editor.locator('code.language-plaintext');
    const operator = editor.locator('code.language-sql .hljs-operator');
    await operator.waitFor();

    async function assertTheme(theme) {
      await root.and(page.locator(`[data-theme="${theme}"]`)).waitFor();
      const [background, foreground, constant, comment] = colors[theme];
      const color = (locator) => locator.evaluate((node) => getComputedStyle(node).color);
      assert.equal(await json.evaluate((code) => getComputedStyle(code.closest('pre')).backgroundColor), background);
      assert.equal(await color(json), foreground);
      assert.equal(await color(json.locator('.hljs-attr').first()), constant);
      assert.equal(await color(editor.locator('code.language-html .hljs-attr')), constant);
      assert.equal(await color(operator), constant);
      assert.equal(await color(markdown.locator('.hljs-code')), comment);
      assert.equal(await color(json.locator('.hljs-punctuation').first()), foreground);
      assert.equal(await color(plain), foreground);
      assert.equal(await plain.locator('[class*="hljs-"]').count(), 0);
      const outside = await page.evaluate(() => {
        const probe = document.createElement('pre');
        probe.dataset.copyEnabled = 'true';
        probe.style.color = '#123456';
        probe.innerHTML = '<code><span class="hljs-attr">outside</span></code>';
        document.body.append(probe);
        const color = getComputedStyle(probe.querySelector('span')).color;
        probe.remove();
        return color;
      });
      assert.equal(outside, 'rgb(18, 52, 86)');
    }

    await assertTheme('dark');
    if (artifactDir) await editor.screenshot({path: artifactDir + '/code-theme-dark.png'});
    await page.getByTitle('Switch to light theme').click();
    await assertTheme('light');
    if (artifactDir) await editor.screenshot({path: artifactDir + '/code-theme-light.png'});

    await page.setViewportSize({width: 320, height: 720});
    await assertTheme('light');
    const copy = json.locator('..').getByRole('button', {name: 'Copy code', exact: true});
    await copy.waitFor();
    const blockBox = await json.locator('..').boundingBox();
    const copyBox = await copy.boundingBox();
    assert.ok(blockBox && copyBox && blockBox.x + blockBox.width <= 320 && copyBox.x + copyBox.width <= 320);
  } finally {
    await page.close();
  }
}
