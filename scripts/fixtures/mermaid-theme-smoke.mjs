import assert from 'node:assert/strict';

export async function smokeMermaidThemes(browser, baseUrl, artifactDir) {
  const context = await browser.newContext({viewport: {width: 1280, height: 960}});
  const page = await context.newPage();
  page.setDefaultTimeout(15000);

  try {
    await page.goto(new URL('editor-lifecycle.html?mermaid-themes', baseUrl).href);

    const customWrap = page.getByTestId('custom-mermaid-editor');
    const defaultWrap = page.getByTestId('default-mermaid-editor');
    const hiddenWrap = page.getByTestId('hidden-mermaid-panel');

    const customSvg = customWrap.locator('.tiptap-mermaid-preview > svg').first();
    const defaultSvg = defaultWrap.locator('.tiptap-mermaid-preview > svg').first();

    // 1. Concurrent rendering: custom-themed editor and default editor render side-by-side without config leakage.
    await customSvg.getByText('Verified', {exact: true}).waitFor();
    await customWrap.locator('.tiptap-mermaid-preview > svg').nth(1).getByText('Save', {exact: true}).waitFor();
    await defaultSvg.getByText('DefaultEnd', {exact: true}).waitFor();

    const readNodeStyle = (svgLocator) =>
      svgLocator.evaluate((svg) => {
        const preview = svg.closest('.tiptap-mermaid-preview');
        const rect = svg.querySelector('.node rect, .node polygon');
        const style = rect ? getComputedStyle(rect) : null;
        return {
          previewBg: preview ? getComputedStyle(preview).backgroundColor : '',
          fill: style?.fill ?? '',
          stroke: style?.stroke ?? '',
          svgHtml: svg.outerHTML,
        };
      });

    const lightCustom = await readNodeStyle(customSvg);
    const lightDefault = await readNodeStyle(defaultSvg);

    assert.equal(lightCustom.previewBg, 'rgb(248, 250, 252)', 'light custom background should apply');
    assert.equal(lightCustom.fill, 'rgb(232, 240, 254)', 'light custom primaryColor should apply');
    assert.ok(
      lightCustom.stroke === 'rgb(26, 115, 232)' || lightCustom.svgHtml.includes('#1a73e8'),
      `light custom primaryBorderColor should apply: ${lightCustom.stroke}`,
    );

    assert.equal(lightDefault.previewBg, 'rgb(255, 255, 255)', 'default editor must keep white preview background');
    assert.notEqual(
      lightDefault.fill,
      lightCustom.fill,
      'custom themeVariables must not leak into a concurrently rendered default editor',
    );
    assert.equal(
      await defaultSvg.getByText('DefaultStart', {exact: true}).evaluate((el) => getComputedStyle(el).color),
      'rgb(51, 51, 51)',
      'default editor must retain Mermaid default theme label colors',
    );

    if (artifactDir) {
      await page.screenshot({path: artifactDir + '/mermaid-themes-light.png', fullPage: true});
    }

    // 2. Theme switching: toggling to dark updates the custom Mermaid SVG without breaking the default editor.
    await page.getByRole('button', {name: 'Toggle shared theme'}).click();
    await page.waitForFunction(() => {
      const rect = document.querySelector('[data-testid="custom-mermaid-editor"] .tiptap-mermaid-preview svg .node rect');
      return rect && getComputedStyle(rect).fill === 'rgb(36, 52, 71)';
    });

    const darkCustom = await readNodeStyle(customSvg);
    const darkDefault = await readNodeStyle(defaultSvg);
    assert.equal(darkCustom.previewBg, 'rgb(30, 36, 44)', 'dark custom background should apply');
    assert.equal(darkCustom.fill, 'rgb(36, 52, 71)', 'dark custom primaryColor should apply');
    assert.ok(
      darkCustom.stroke === 'rgb(100, 181, 246)' || darkCustom.svgHtml.includes('#64b5f6'),
      `dark custom primaryBorderColor should apply: ${darkCustom.stroke}`,
    );
    assert.notEqual(darkDefault.fill, darkCustom.fill, 'dark custom variables must not leak to default editor');

    if (artifactDir) {
      await page.screenshot({path: artifactDir + '/mermaid-themes-dark.png', fullPage: true});
    }

    // 3. Hidden-to-visible rendering via ResizeObserver.
    assert.equal(await hiddenWrap.locator('.tiptap-mermaid-preview > svg').count(), 0, 'hidden diagram should defer rendering');
    await page.getByRole('button', {name: 'Toggle hidden diagram'}).click();
    const hiddenSvg = hiddenWrap.locator('.tiptap-mermaid-preview > svg').first();
    await hiddenSvg.getByText('VisibleNow', {exact: true}).waitFor();
    const hiddenBox = await hiddenSvg.boundingBox();
    assert.ok(hiddenBox && hiddenBox.width > 80 && hiddenBox.height > 20, `hidden diagram did not measure properly: ${JSON.stringify(hiddenBox)}`);

    // 4. SVG HTML export preserves custom theme styling, guards against stale SVG during theme switch,
    //    and maintains strict security (no script/inline SVG injection).
    // Immediately switch theme and serialize in the same turn before the async re-render completes:
    // the stale-theme SVG must not be exported.
    const staleSwitchExport = await page.evaluate(async () => {
      const {serializeDocumentFile} = await import('/src/components/TiptapEditor/documentFiles.ts');
      const editorEl = document.querySelector('[data-testid="custom-mermaid-editor"] .ProseMirror');
      const toggleBtn = Array.from(document.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Toggle shared theme'),
      );
      toggleBtn?.click();
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const html = serializeDocumentFile(editorEl.editor, 'html', 'during-switch.html');
      return html;
    });
    const staleViewer = await browser.newPage({viewport: {width: 960, height: 720}, offline: true});
    try {
      await staleViewer.setContent(staleSwitchExport);
      // If the async light render hasn't finished yet, img count is 0 (fell back to source);
      // if it already finished, it must contain the new light theme color, never the old dark color.
      const imgs = staleViewer.locator('pre[data-diagram] img');
      const imgCount = await imgs.count();
      if (imgCount > 0) {
        const src = await imgs.first().getAttribute('srcset');
        const decoded = decodeURIComponent((src ?? '').slice('data:image/svg+xml,'.length));
        assert.ok(
          !decoded.includes('#243447') && !decoded.includes('rgb(36, 52, 71)'),
          'theme switch export must never include the previous theme SVG',
        );
      }
    } finally {
      await staleViewer.close();
    }
    // Switch back to dark and wait for the dark custom SVG to finish rendering.
    await page.getByRole('button', {name: 'Toggle shared theme'}).click();
    await page.waitForFunction(() => {
      const preview = document.querySelector('[data-testid="custom-mermaid-editor"] .tiptap-mermaid-preview');
      const rect = preview?.querySelector('svg .node rect');
      return Boolean(preview?.getAttribute('data-mermaid-source')) && rect && getComputedStyle(rect).fill === 'rgb(36, 52, 71)';
    });

    const exportedHtml = await customWrap.locator('.ProseMirror').evaluate(async ({editor}) => {
      const {serializeDocumentFile} = await import('/src/components/TiptapEditor/documentFiles.ts');
      return serializeDocumentFile(editor, 'html', 'themed-diagram.html');
    });
    const viewer = await browser.newPage({viewport: {width: 960, height: 720}, offline: true});
    try {
      await viewer.setContent(exportedHtml);
      assert.equal(await viewer.locator('script, svg, iframe, button').count(), 0);
      const exportedPre = viewer.locator('pre[data-diagram]').first();
      assert.equal(
        await exportedPre.evaluate((el) => getComputedStyle(el).backgroundColor),
        'rgb(30, 36, 44)',
        'exported HTML diagram container should preserve custom dark background',
      );
      const img = exportedPre.locator('img');
      const imgMeta = await img.evaluate(async (el) => {
        await el.decode();
        return {
          src: el.currentSrc,
          width: el.naturalWidth,
          height: el.naturalHeight,
        };
      });
      assert.ok(imgMeta.src.startsWith('data:image/svg+xml'));
      assert.ok(imgMeta.width > 0 && imgMeta.height > 0);
      const decodedSvg = decodeURIComponent(imgMeta.src.slice('data:image/svg+xml,'.length));
      assert.ok(decodedSvg.includes('#243447') || decodedSvg.includes('rgb(36, 52, 71)'), 'exported SVG should include custom theme colors');
      if (artifactDir) {
        await viewer.screenshot({path: artifactDir + '/mermaid-themes-exported-dark.png', fullPage: true});
      }
    } finally {
      await viewer.close();
    }

    // 5. Invalid syntax error state and clean recovery to a valid diagram.
    await page.getByRole('button', {name: 'Break syntax'}).click();
    await customWrap.locator('.tiptap-mermaid-error').waitFor();
    assert.equal(await customWrap.locator('.tiptap-mermaid-preview > svg').count(), 0);

    await page.getByRole('button', {name: 'Recover syntax'}).click();
    const recoveredSvg = customWrap.locator('.tiptap-mermaid-preview > svg').first();
    await recoveredSvg.getByText('Recovered', {exact: true}).waitFor();
    await recoveredSvg.getByText('Clean', {exact: true}).waitFor();
    assert.equal(await customWrap.locator('.tiptap-mermaid-error').count(), 0);
    const recoveredStyle = await readNodeStyle(recoveredSvg);
    assert.equal(recoveredStyle.fill, 'rgb(36, 52, 71)', 'recovered diagram must keep the active custom theme');

    // 6. Strict securityLevel remains enforced even with custom themes (click callback / script blocked).
    await customWrap.locator('.ProseMirror').evaluate(({editor}) => {
      editor.commands.setContent(
        '<pre><code class="language-mermaid">flowchart LR\n  A["&lt;img src=x onerror=alert(1)&gt;Safe"] --&gt; B[End]</code></pre>',
      );
    });
    await customWrap.locator('.tiptap-mermaid-preview > svg').getByText('End', {exact: true}).waitFor();
    const hasScriptOrHandler = await customWrap.locator('.tiptap-mermaid-preview > svg').evaluate((svg) =>
      Boolean(svg.querySelector('script, [onerror], [onclick]')),
    );
    assert.equal(hasScriptOrHandler, false, 'securityLevel: strict must strip scripts and event handlers');
  } finally {
    await context.close();
  }
}
