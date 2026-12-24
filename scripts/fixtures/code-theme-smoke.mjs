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

    // Extended highlighting languages: YAML, Rust, shell alias, unknown language, and Mermaid preservation.
    await page.setViewportSize({width: 960, height: 900});
    const extendedSource = [
      '```yaml\nservice:\n  name: editor\n  replicas: 3\n```',
      '```rust\nfn main() {\n    println!("hello");\n}\n```',
      '```shell\nif [ -f README.md ]; then\n  echo "ok"\nfi\n```',
      '```MyCustomLang\nalpha -> beta\n  keep exact text\n```',
      '```mermaid\nflowchart LR\n  A[Code] --> B[Diagram]\n```',
    ].join('\n\n');
    await page.getByRole('textbox', {name: 'Markdown source'}).fill(extendedSource);
    await page.getByRole('button', {name: 'Load Markdown string'}).click();

    await editor.locator('code.language-yaml .hljs-attr').first().waitFor();
    await editor.locator('code.language-rust .hljs-keyword').first().waitFor();
    await editor.locator('code.language-shell .hljs-keyword').first().waitFor();
    await editor.locator('.tiptap-mermaid-preview svg').getByText('Diagram', {exact: true}).waitFor();

    const extendedState = await editor.evaluate(async ({editor: instance}) => {
      const {tiptapEditorLowlight} = await import('/src/components/TiptapEditor/lowlight.ts');
      const {parseDocumentFile} = await import('/src/components/TiptapEditor/documentFiles.ts');
      const blocks = instance.getJSON().content
        .filter((node) => node.type === 'codeBlock')
        .map((node) => ({language: node.attrs?.language, text: node.content?.[0]?.text ?? ''}));
      const domBlocks = Array.from(document.querySelectorAll('.ProseMirror pre[data-language]')).map((pre) => ({
        dataLanguage: pre.getAttribute('data-language'),
        codeClass: pre.querySelector('code')?.className ?? '',
        triggerLabel: pre.querySelector('.tiptap-editor-code-block-language-trigger-label')?.textContent ?? '',
        tokenCount: pre.querySelectorAll('code span[class*="hljs-"]').length,
        text: pre.querySelector('code')?.textContent ?? '',
      }));
      const markdownOut = instance.getMarkdown();
      const reparsed = parseDocumentFile(instance, 'markdown', markdownOut).content
        .filter((node) => node.type === 'codeBlock')
        .map((node) => ({language: node.attrs?.language, text: node.content?.[0]?.text ?? ''}));
      // Automatic detection must stay bounded to the curated subset (not Rust).
      const autoDetected = tiptapEditorLowlight.highlightAuto('fn main() { let x: i32 = 1; println!("{x}"); }').data?.language ?? null;
      return {
        blocks,
        domBlocks,
        reparsed,
        autoDetected,
        registeredCount: tiptapEditorLowlight.listLanguages().length,
      };
    });

    assert.ok(extendedState.registeredCount > 100, `expected full lowlight registry, got ${extendedState.registeredCount}`);
    assert.notEqual(extendedState.autoDetected, 'rust', 'highlightAuto should stay bounded to the curated subset');
    assert.deepEqual(
      extendedState.blocks.map((b) => b.language),
      ['yaml', 'rust', 'shell', 'MyCustomLang', 'mermaid'],
    );
    assert.deepEqual(extendedState.reparsed, extendedState.blocks, 'Markdown round-trip altered extended code block languages or source');
    assert.deepEqual(
      extendedState.domBlocks.map((b) => [b.dataLanguage, b.codeClass, b.triggerLabel]),
      [
        ['yaml', 'language-yaml', 'yaml'],
        ['rust', 'language-rust', 'rust'],
        ['shell', 'language-shell', 'shell'],
        ['mycustomlang', 'language-mycustomlang', 'MyCustomLang'],
      ],
    );
    assert.ok(extendedState.domBlocks[0].tokenCount > 0, 'yaml should be highlighted');
    assert.ok(extendedState.domBlocks[1].tokenCount > 0, 'rust should be highlighted');
    assert.ok(extendedState.domBlocks[2].tokenCount > 0, 'shell alias should be highlighted as bash');
    assert.equal(extendedState.domBlocks[3].text, 'alpha -> beta\n  keep exact text');
    if (artifactDir) await editor.screenshot({path: artifactDir + '/code-languages-extended.png'});
  } finally {
    await page.close();
  }
}
