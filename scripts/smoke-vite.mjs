import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import process from 'node:process';
import {spawn, spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';

const repoRoot = process.cwd();
const isDemo = process.argv[2] === '--demo';
const sampleRoot = path.join(repoRoot, '.tmp', isDemo ? 'demo-vite' : 'smoke-vite');
const smokeArtifactDir = process.env.TIPTAP_EDITOR_SMOKE_ARTIFACT_DIR ?? '';
const bin = path.join(repoRoot, 'bin', 'tiptap-editor.js');
const targetPath = 'src/components/TiptapEditor';
const packageJson = {
  private: true,
  type: 'module',
  scripts: {
    build: 'tsc -b && vite build',
    dev: 'vite --host 127.0.0.1',
  },
  dependencies: {
    '@vitejs/plugin-react': '^4.5.0',
    vite: '^6.3.5',
    typescript: '~5.8.3',
    react: '^19.2.0',
    'react-dom': '^19.2.0',
    '@types/react': '^19.2.14',
    '@types/react-dom': '^19.2.3',
  },
  devDependencies: {},
};

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd ?? sampleRoot,
    encoding: 'utf8',
    stdio: options.stdio ?? 'pipe',
    shell: false,
    ...options,
  });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} failed\nstdout:\n${result.stdout}\nstderr:\n${result.stderr}`);
  }
  return result;
}

function waitForHttp(url, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const attempt = () => {
      http
        .get(url, (response) => {
          response.resume();
          if (response.statusCode && response.statusCode < 500) {
            resolve(undefined);
            return;
          }
          retry();
        })
        .on('error', retry);
    };
    const retry = () => {
      if (Date.now() >= deadline) {
        reject(new Error(`Timed out waiting for ${url}`));
        return;
      }
      setTimeout(attempt, 350);
    };
    attempt();
  });
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : null;
      server.close(() => {
        if (port === null) {
          reject(new Error('Could not allocate a free TCP port.'));
          return;
        }
        resolve(port);
      });
    });
  });
}

function smokeWithPlaywright(url) {
  const script = `
    import { chromium } from 'playwright';
    import { smokeMarkdown } from ${JSON.stringify(pathToFileURL(path.join(repoRoot, 'scripts', 'fixtures', 'markdown-smoke.mjs')).href)};
    import { smokeDocumentFiles } from ${JSON.stringify(pathToFileURL(path.join(repoRoot, 'scripts', 'fixtures', 'document-files-smoke.mjs')).href)};
    import { smokeMobileToolbar } from ${JSON.stringify(pathToFileURL(path.join(repoRoot, 'scripts', 'fixtures', 'mobile-toolbar-smoke.mjs')).href)};
    import { smokeCodeTheme } from ${JSON.stringify(pathToFileURL(path.join(repoRoot, 'scripts', 'fixtures', 'code-theme-smoke.mjs')).href)};
    import { smokeShowcase } from ${JSON.stringify(pathToFileURL(path.join(repoRoot, 'scripts', 'fixtures', 'showcase-smoke.mjs')).href)};
    const artifactDir = ${JSON.stringify(smokeArtifactDir)};
    const browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto(${JSON.stringify(url)}, { waitUntil: 'networkidle' });

    const root = page.locator('.tiptap-editor-root');
    await root.waitFor({ timeout: 10000 });
    await page.locator('.tiptap-editor-toolbar').waitFor({ timeout: 5000 });
    await page.locator('.tiptap-editor-content h1', { hasText: 'Editor smoke' }).waitFor({ timeout: 5000 });
    await page.locator('.ProseMirror [data-type="inline-math"] math msup').waitFor({timeout: 5000});
    await page.locator('.ProseMirror [data-type="block-math"] math mfrac').waitFor({timeout: 5000});
    await page.locator('.tiptap-editor-content table').waitFor({ timeout: 5000 });
    await page.locator('.tiptap-editor-content pre code.language-python').waitFor({ timeout: 5000 });
    await page.locator('.tiptap-editor-callout-node', { hasText: 'Callout smoke' }).waitFor({ timeout: 5000 });

    const editor = root.locator('.ProseMirror');
    const cssScope = await editor.evaluate((element) => {
      const probe = document.createElement('div');
      probe.className = 'ProseMirror ProseMirror-focused ProseMirror-hideselection';
      probe.innerHTML = '<span>text</span><img class="ProseMirror-separator" width="16" height="16"><div class="ProseMirror-gapcursor"></div>';
      const separator = probe.querySelector('.ProseMirror-separator');
      const cursor = probe.querySelector('.ProseMirror-gapcursor');
      const text = probe.querySelector('span');
      const readStyles = () => ({
        position: getComputedStyle(probe).position,
        separatorWidth: getComputedStyle(separator).width,
        gapCursor: getComputedStyle(cursor, '::after').borderTopStyle,
        textCaretColor: getComputedStyle(text).caretColor,
      });

      document.body.append(probe);
      const outside = readStyles();
      element.closest('.tiptap-editor-root').append(probe);
      const inside = readStyles();
      const gapCursorFocused = getComputedStyle(cursor).display;
      probe.classList.remove('ProseMirror-focused');
      const gapCursorBlurred = getComputedStyle(cursor).display;
      probe.remove();

      return {
        hasGlobalStyle: Boolean(document.head.querySelector('style[data-tiptap-style]')),
        outside,
        inside,
        gapCursorFocused,
        gapCursorBlurred,
        editorWhiteSpace: getComputedStyle(element).whiteSpace,
      };
    });
    if (
      cssScope.hasGlobalStyle ||
      cssScope.outside.position !== 'static' ||
      cssScope.outside.separatorWidth !== '16px' ||
      cssScope.outside.gapCursor !== 'none' ||
      cssScope.outside.textCaretColor === 'rgba(0, 0, 0, 0)'
    ) {
      throw new Error('ProseMirror styles leaked outside the editor: ' + JSON.stringify(cssScope));
    }
    if (
      cssScope.inside.separatorWidth !== '0px' ||
      cssScope.inside.gapCursor !== 'solid' ||
      cssScope.inside.textCaretColor !== 'rgba(0, 0, 0, 0)' ||
      cssScope.gapCursorFocused !== 'block' ||
      cssScope.gapCursorBlurred !== 'none' ||
      cssScope.editorWhiteSpace !== 'break-spaces'
    ) {
      throw new Error('ProseMirror editing styles are missing inside the editor: ' + JSON.stringify(cssScope));
    }

    await page.locator('.tiptap-code-copy-button').first().click();

    await page.locator('.tiptap-editor-content th').first().click();
    await page.getByTitle('코드 블록').first().click();
    const generatedCodeLanguageTrigger = page
      .locator('.tiptap-editor-content table .tiptap-editor-code-block-language-trigger')
      .first();
    await generatedCodeLanguageTrigger.waitFor({ timeout: 5000 });
    await generatedCodeLanguageTrigger.click();
    const generatedCodeLanguageMenu = page.locator('.tiptap-editor-code-block-language-content').first();
    await generatedCodeLanguageMenu.waitFor({ state: 'visible', timeout: 5000 });
    const generatedLanguageMenuState = await generatedCodeLanguageMenu.evaluate((element) => {
      const style = getComputedStyle(element);
      const box = element.getBoundingClientRect();
      return {
        backgroundColor: style.backgroundColor,
        closestRoot: Boolean(element.closest('.tiptap-editor-root')),
        itemCount: element.querySelectorAll('.tiptap-editor-code-block-language-item').length,
        minWidth: Number.parseFloat(style.minWidth),
        width: box.width,
      };
    });
    if (
      !generatedLanguageMenuState.closestRoot ||
      generatedLanguageMenuState.itemCount < 10 ||
      generatedLanguageMenuState.minWidth < 140 ||
      generatedLanguageMenuState.width < 140 ||
      generatedLanguageMenuState.backgroundColor !== 'rgb(17, 24, 39)'
    ) {
      throw new Error('generated code block language menu style is not applied: ' + JSON.stringify(generatedLanguageMenuState));
    }
    await page.keyboard.press('Escape');

    const densityVars = await root.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        fontScale: style.getPropertyValue('--tiptap-editor-font-scale').trim(),
        spacingScale: style.getPropertyValue('--tiptap-editor-spacing-scale').trim(),
        componentScale: style.getPropertyValue('--tiptap-editor-component-scale').trim(),
      };
    });
    if (densityVars.fontScale !== '0.9' || densityVars.spacingScale !== '0.8' || densityVars.componentScale !== '0.8') {
      throw new Error('density variables were not applied: ' + JSON.stringify(densityVars));
    }

    const calloutStyle = await page.locator('.tiptap-editor-callout-node', { hasText: 'Callout smoke' }).evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        borderTopWidth: style.borderTopWidth,
        borderLeftWidth: style.borderLeftWidth,
        borderTopStyle: style.borderTopStyle,
        borderLeftStyle: style.borderLeftStyle,
        borderRadius: style.borderRadius,
        backgroundColor: style.backgroundColor,
      };
    });
    if (calloutStyle.borderTopWidth !== calloutStyle.borderLeftWidth || calloutStyle.borderTopStyle !== 'solid' || calloutStyle.borderLeftStyle !== 'solid') {
      throw new Error('callout should use a full border, not a blockquote-like left border: ' + JSON.stringify(calloutStyle));
    }
    if (calloutStyle.borderTopWidth !== '1px' || calloutStyle.backgroundColor !== 'rgb(42, 42, 42)') {
      throw new Error('callout default style drifted from the expected values: ' + JSON.stringify(calloutStyle));
    }

    const blockquoteStyle = await page.locator('.tiptap-editor-content blockquote', { hasText: 'Quote smoke' }).evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        borderTopWidth: style.borderTopWidth,
        borderLeftWidth: style.borderLeftWidth,
        fontStyle: style.fontStyle,
      };
    });
    if (blockquoteStyle.borderLeftWidth === calloutStyle.borderLeftWidth || blockquoteStyle.fontStyle !== 'italic') {
      throw new Error('blockquote and callout styles should remain visually distinct: ' + JSON.stringify({blockquoteStyle, calloutStyle}));
    }

    const firstClickToolbarState = await page.locator('.tiptap-editor-toolbar [title]').evaluateAll((elements) =>
      elements
        .filter((element) => ['제목', '목록', '콜아웃', '코드 블록', '링크', '표'].includes(element.getAttribute('title') ?? ''))
        .map((element) => ({ title: element.getAttribute('title'), disabled: element.hasAttribute('disabled') })),
    );
    const firstClickDisabledControls = firstClickToolbarState.filter((state) => state.disabled);
    if (firstClickDisabledControls.length > 0) {
      throw new Error('toolbar controls are disabled before editor focus: ' + JSON.stringify(firstClickDisabledControls));
    }

    await page.getByTestId('locale-toggle').click();
    await page.getByRole('toolbar', { name: 'Text editing tools' }).waitFor({ timeout: 5000 });
    await page.locator('.tiptap-editor-toolbar [title="Heading"]').waitFor({ timeout: 5000 });
    await page.getByTestId('locale-toggle').click();
    await page.getByRole('toolbar', { name: '텍스트 편집 도구' }).waitFor({ timeout: 5000 });
    await page.locator('.tiptap-editor-toolbar [title="제목"]').waitFor({ timeout: 5000 });

    async function assertOverlayKeyboardFocus(name, trigger, selector) {
      await trigger.focus();
      await page.keyboard.press('Enter');
      const overlay = page.locator(selector).first();
      await overlay.waitFor({ state: 'visible', timeout: 5000 });
      const box = await overlay.boundingBox();
      if (!box || box.width <= 0 || box.height <= 0) {
        throw new Error(name + ' overlay is not visible: ' + JSON.stringify(box));
      }
      await page.keyboard.press('Escape');
      await overlay.waitFor({state: 'detached', timeout: 5000});
      await trigger.and(page.locator(':focus')).waitFor({timeout: 5000});
    }

    await assertOverlayKeyboardFocus('heading dropdown', page.getByTitle('제목', {exact: true}), '.tiptap-editor-dropdown-content');
    await assertOverlayKeyboardFocus('list dropdown', page.getByTitle('목록'), '.tiptap-editor-dropdown-content');
    await assertOverlayKeyboardFocus('code block dropdown', page.getByTitle('코드 블록').nth(1), '.tiptap-editor-dropdown-content');
    await assertOverlayKeyboardFocus('table dropdown', page.getByTitle('표').nth(1), '.tiptap-editor-dropdown-content');
    await assertOverlayKeyboardFocus('link popover', page.getByTitle('링크'), '.tiptap-editor-popover-content');
    await assertOverlayKeyboardFocus('callout popover', page.getByTitle('콜아웃'), '.tiptap-editor-callout-control-panel');
    await assertOverlayKeyboardFocus('code language menu', root.locator('.ProseMirror .tiptap-editor-code-block-language-trigger').first(), '.tiptap-editor-code-block-language-content');

    await editor.click();
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+End' : 'Control+End');
    await page.keyboard.type(' standalone smoke');
    await page.locator('.ProseMirror p', { hasText: 'standalone smoke' }).waitFor({ timeout: 5000 });

    await page.getByTitle('굵게').click();
    await page.keyboard.type(' bold smoke');
    await page.waitForFunction(() => document.querySelector('[data-testid="html-output"]')?.textContent?.includes('bold smoke'));
    const htmlAfterBold = await page.locator('[data-testid="html-output"]').textContent();
    if (!htmlAfterBold?.includes('<strong>') && !htmlAfterBold?.includes('<b>')) {
      throw new Error('bold toolbar did not produce strong/b tag: ' + htmlAfterBold);
    }

    await page.getByTitle('표').first().click();
    await page.locator('.tiptap-editor-content table').last().waitFor({ timeout: 5000 });

    async function resetSample() {
      await page.getByTestId('sample-reset').click();
      await page.waitForTimeout(120);
      await page.locator('.tiptap-editor-content h1', { hasText: 'Editor smoke' }).waitFor({ timeout: 5000 });
    }

    async function selectNodeContents(locator) {
      await locator.click({clickCount: 3});
      await page.waitForTimeout(80);
    }

    await resetSample();
    const initialParagraph = page.locator('.ProseMirror p', { hasText: 'Initial paragraph' }).first();
    const tableCells = page.locator('.ProseMirror tbody td');
    const tableMenu = page.getByTitle('표').nth(1);
    const mergeOrSplit = page.getByRole('menuitem', {name: '셀 병합/분할'});
    await tableCells.first().click();
    await tableMenu.click();
    if (!(await mergeOrSplit.isDisabled())) {
      throw new Error('merge/split should be disabled in a single unmerged cell');
    }
    await page.keyboard.press('Escape');
    const firstCell = await tableCells.first().boundingBox();
    const secondCell = await tableCells.last().boundingBox();
    await page.mouse.move(firstCell.x + firstCell.width / 2, firstCell.y + firstCell.height / 2);
    await page.mouse.down();
    await page.mouse.move(secondCell.x + secondCell.width / 2, secondCell.y + secondCell.height / 2, {steps: 8});
    await page.mouse.up();
    await page.locator('.ProseMirror td.selectedCell').nth(1).waitFor({timeout: 5000});
    await tableMenu.click();
    await mergeOrSplit.click();
    const mergedCell = page.locator('.ProseMirror td[colspan="2"]');
    await mergedCell.waitFor({timeout: 5000});
    const mergedText = await mergedCell.textContent();
    if (!mergedText.includes('Table') || !mergedText.includes('Rich node')) {
      throw new Error('merging dropped content from the selected cells');
    }
    await mergedCell.click();
    await tableMenu.click();
    await mergeOrSplit.click();
    await tableCells.nth(1).waitFor({timeout: 5000});

    await resetSample();
    await selectNodeContents(initialParagraph);
    await page.getByTitle('기울임').click();
    await page.getByTitle('취소선').click();
    await page.waitForFunction(() => {
      const html = document.querySelector('[data-testid="html-output"]')?.textContent ?? '';
      return html.includes('<em>') && (html.includes('<s>') || html.includes('<strike>'));
    });

    await resetSample();
    await page.locator('.ProseMirror h1', { hasText: 'Editor smoke' }).click();
    await page.getByTitle('제목', {exact: true}).click();
    await page.getByText('문단', { exact: true }).last().click();
    await page.locator('.ProseMirror h1', { hasText: 'Editor smoke' }).waitFor({ state: 'detached', timeout: 5000 });
    await page.locator('.ProseMirror p', { hasText: 'Editor smoke' }).waitFor({ timeout: 5000 });
    await editor.and(page.locator(':focus')).waitFor({timeout: 5000});

    await resetSample();
    await initialParagraph.click();
    await page.getByTitle('인용문').click();
    if ((await page.locator('.ProseMirror blockquote').count()) !== 2) {
      throw new Error('blockquote toolbar did not wrap the selected paragraph');
    }

    await resetSample();
    await selectNodeContents(initialParagraph);
    await page.getByTitle('링크').click();
    const linkInput = page.getByRole('textbox', { name: '링크 URL' });
    await linkInput.fill('https://example.com/docs');
    await page.getByRole('button', { name: '적용', exact: true }).click();
    const linkedParagraph = page.locator('.ProseMirror a', { hasText: 'Initial paragraph' });
    await linkedParagraph.waitFor({ timeout: 5000 });
    const linkAttributes = await linkedParagraph.evaluate((element) => ({
      href: element.getAttribute('href'),
      target: element.getAttribute('target'),
      rel: element.getAttribute('rel'),
    }));
    if (
      linkAttributes.href !== 'https://example.com/docs' ||
      linkAttributes.target !== '_blank' ||
      !linkAttributes.rel?.includes('noopener') ||
      !linkAttributes.rel?.includes('noreferrer')
    ) {
      throw new Error('link attributes are unsafe or incomplete: ' + JSON.stringify(linkAttributes));
    }
    await page.evaluate(() => {
      globalThis.__tiptapOpenCalls = [];
      window.open = (...args) => {
        globalThis.__tiptapOpenCalls.push(args);
        return null;
      };
    });
    await linkedParagraph.click();
    await page.waitForTimeout(80);
    await page.evaluate(() => {
      globalThis.__tiptapOpenCalls = [];
    });
    await page.getByTitle('링크').click();
    await page.getByRole('button', { name: '링크 열기', exact: true }).click();
    const openCalls = await page.evaluate(() => globalThis.__tiptapOpenCalls);
    if (
      openCalls.length !== 1 ||
      openCalls[0][0] !== 'https://example.com/docs' ||
      openCalls[0][1] !== '_blank' ||
      !String(openCalls[0][2]).includes('noopener')
    ) {
      throw new Error('open link action did not use a safe new window: ' + JSON.stringify(openCalls));
    }
    for (const url of ['javascript:alert(1)', 'unsupported:example', 'https://[']) {
      await linkInput.fill(url);
      if (!(await page.getByRole('button', {name: '링크 열기', exact: true}).isDisabled()) ||
          !(await page.getByRole('button', {name: '적용', exact: true}).isDisabled())) {
        throw new Error('an invalid link must disable both open and apply');
      }
      await linkInput.press('Enter');
    }
    if (await linkedParagraph.getAttribute('href') !== 'https://example.com/docs' ||
        await page.evaluate(() => globalThis.__tiptapOpenCalls.length) !== 1) {
      throw new Error('an invalid URL changed the document or opened a window');
    }
    await linkInput.fill('/relative-docs');
    if (await page.getByRole('button', {name: '링크 열기', exact: true}).isDisabled() ||
        await page.getByRole('button', {name: '적용', exact: true}).isDisabled()) {
      throw new Error('a relative URL must remain valid for both link actions');
    }
    await page.keyboard.press('Escape');

    await resetSample();
    const codeText = page.locator('.ProseMirror pre code', { hasText: "print('hello')" }).first();
    await codeText.click();
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+a' : 'Control+a');
    const selectedCodeText = await page.evaluate(() => window.getSelection()?.toString() ?? '');
    if (selectedCodeText.trim() !== "print('hello')") {
      throw new Error('code block select-all escaped the active block: ' + JSON.stringify(selectedCodeText));
    }

    const pasteText = (text, html) => editor.evaluate((element, {text, html}) => {
      const data = new DataTransfer();
      data.setData('text/plain', text);
      if (html) data.setData('text/html', html);
      element.dispatchEvent(new ClipboardEvent('paste', {
        clipboardData: data, bubbles: true, cancelable: true,
      }));
    }, {text, html});
    const literalCode = '# comment\\n\\n  **literal**';
    await pasteText(literalCode);
    const pastedCode = editor.locator('pre code.language-python');
    if (await pastedCode.textContent({timeout: 5000}) !== literalCode) {
      throw new Error('Markdown-looking source was not pasted verbatim into the code block');
    }

    await resetSample();
    await initialParagraph.click();
    await page.keyboard.press('End');
    await pasteText(' **formatted paste**');
    await editor.locator('strong', {hasText: 'formatted paste'}).waitFor({timeout: 5000});

    await pasteText(' **literal markers**', '<p><u> **literal markers**</u></p>');
    await editor.locator('u', {hasText: '**literal markers**'}).waitFor({timeout: 5000});
    if (await editor.locator('strong', {hasText: 'literal markers'}).count()) {
      throw new Error('rich clipboard content was replaced with Markdown from its plain-text fallback');
    }
    await pasteText(' ~~plain strike~~');
    await editor.locator('s', {hasText: 'plain strike'}).waitFor({timeout: 5000});

    for (const [markdown, selector, label] of [
      [' **bold**', 'strong', 'bold'],
      [' __strong__', 'strong', 'strong'],
      [' _emphasis_', 'em', 'emphasis'],
      [' ~~strike~~', 's', 'strike'],
      [' ==highlight==', 'mark', 'highlight'],
      [' [docs](/docs)', 'a[href="/docs"]', 'docs'],
    ]) {
      await resetSample();
      await initialParagraph.waitFor();
      await editor.evaluate((element) => {
        const {editor} = element;
        let position;
        editor.state.doc.descendants((node, pos) => {
          if (node.type.name === 'paragraph' && node.textContent === 'Initial paragraph') {
            position = pos + 1 + 'Initial'.length;
          }
        });
        editor.commands.setTextSelection(position);
      });
      await pasteText(markdown);
      const inlineMark = editor.locator('p').filter({hasText:'Initial ' + label + ' paragraph'})
        .locator(selector, {hasText:label});
      if (!await inlineMark.count()) {
        throw new Error('inline Markdown split the existing paragraph: ' + markdown + ' -> ' + await editor.evaluate(
          (element) => element.editor.getHTML(),
        ));
      }
    }

    await resetSample();
    await initialParagraph.click();
    await page.keyboard.press('End');
    await pasteText('1. First pasted item\\n2. Second pasted item');
    const pastedList = editor.locator('ol').filter({hasText:'Second pasted item'});
    await pastedList.waitFor({timeout:5000});
    if (await pastedList.locator('li').count() !== 2) {
      throw new Error('multiline Markdown lost its list structure');
    }

    await page.getByTestId('empty-reset').click();
    await editor.focus();
    await pasteText('~literal~ and 1~3 with ~~strike~~ and ' + String.fromCharCode(96) + '~code~ ~~code~~' + String.fromCharCode(96));
    const tildeParagraph = editor.locator('p', {hasText: 'strike'});
    const tildeHtml = await tildeParagraph.innerHTML();
    if (tildeHtml !== '~literal~ and 1~3 with <s>strike</s> and <code>~code~ ~~code~~</code>') {
      throw new Error('Markdown did not preserve literal tildes: ' + tildeHtml);
    }

    const fenceSource = ['cd ~/lab', "printf '%s' '$& $$'"];
    for (const [fence, newline] of [['~~~', '\\n'], ['  ~~~~', '\\r\\n'], [String.fromCharCode(96).repeat(3), '\\n']]) {
      await page.getByTestId('empty-reset').click();
      await editor.focus();
      await pasteText([fence + 'bash', ...fenceSource, fence].join(newline));
      const code = await editor.locator('pre code.language-bash').textContent({timeout: 5000});
      if (code !== fenceSource.join('\\n')) {
        throw new Error('fenced Markdown paste changed code text: ' + JSON.stringify({fence, code}));
      }
    }

    for (const [lines, expectedRows] of [
      [['| Name | Score |', '| :--- | ---: |', '| Ada | 10 |'], [['Name', 'Score'], ['Ada', '10']]],
      [['Name | Score', '--- | ---'], [['Name', 'Score']]],
    ]) {
      await page.getByTestId('empty-reset').click();
      await editor.focus();
      await pasteText(lines.join('\\n'));
      const rows = await editor.locator('table tr').evaluateAll((rows) =>
        rows.map((row) => Array.from(row.cells, (cell) => cell.textContent)),
      );
      if (JSON.stringify(rows) !== JSON.stringify(expectedRows) || await editor.locator('table th').count() !== 2) {
        throw new Error('standalone Markdown table was not pasted as a table: ' + JSON.stringify(rows));
      }
    }

    await page.getByTestId('empty-reset').click();
    await editor.focus();
    const invalidTable = 'Name | Score\\n--- | --- | ---';
    await pasteText(invalidTable);
    const plainText = await editor.evaluate((element) => element.editor.getText({blockSeparator: '\\n'}));
    if (plainText !== invalidTable || await editor.locator('table').count()) {
      throw new Error('invalid Markdown table did not fall back to plain text');
    }

    await resetSample();
    const copyButton = editor.locator('.tiptap-code-copy-button').first();
    const copyIcon = await copyButton.locator('svg').innerHTML();
    const copyBounds = await copyButton.boundingBox();
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {writeText: async () => { throw new DOMException('Copy denied', 'NotAllowedError'); }},
      });
    });
    await copyButton.click();
    const copyFailed = copyButton.and(page.locator('[data-copy-state="failure"]'));
    await copyFailed.waitFor({timeout: 5000});
    const failedBounds = await copyFailed.boundingBox();
    if (await copyFailed.locator('svg').innerHTML() === copyIcon ||
        !copyBounds || !failedBounds || copyBounds.width !== failedBounds.width || copyBounds.height !== failedBounds.height) {
      throw new Error('copy failure did not change the icon or shifted the button size');
    }
    await editor.getByRole('status').filter({hasText: '복사 실패'}).waitFor({timeout: 5000});
    await copyButton.and(page.locator('[data-copy-state="idle"]')).waitFor({timeout: 5000});

    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {configurable: true, value: undefined});
      document.execCommand = () => { throw new Error('Legacy copy unavailable'); };
    });
    await copyButton.click();
    await copyFailed.waitFor({timeout: 5000});
    if (await page.locator('body > textarea').count() !== 0) {
      throw new Error('legacy copy did not remove its temporary textarea');
    }

    await page.evaluate(() => {
      Reflect.deleteProperty(document, 'execCommand');
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {writeText: async (text) => {
          if (text !== "print('hello')") throw new Error('wrong clipboard content: ' + text);
        }},
      });
    });
    await copyButton.click();
    await copyButton.and(page.locator('[data-copy-state="success"]')).waitFor({timeout: 5000});
    await page.evaluate(() => Reflect.deleteProperty(navigator, 'clipboard'));

    await resetSample();
    await initialParagraph.click();
    await page.keyboard.press('End');
    await page.keyboard.insertText(' 가나다');
    await page.waitForFunction(() =>
      document.querySelector('[data-testid="html-output"]')?.textContent?.includes('가나다'),
    );

    await resetSample();
    await page.locator('.tiptap-editor-callout-node', { hasText: 'Callout smoke' }).click();
    await page.getByTitle('콜아웃 해제').click();
    await page.locator('.tiptap-editor-callout-node').waitFor({ state: 'detached', timeout: 5000 });
    const htmlAfterCalloutUnset = await page.getByTestId('html-output').textContent();
    if (htmlAfterCalloutUnset?.includes('<callout')) {
      throw new Error('callout unset did not update serialized HTML: ' + htmlAfterCalloutUnset);
    }

    await page.getByTestId('empty-reset').click();
    await page.waitForTimeout(120);
    const emptyEditor = page.locator('.ProseMirror');
    await emptyEditor.click();
    await page.keyboard.type('Empty document smoke');
    await page.locator('.ProseMirror > p', { hasText: 'Empty document smoke' }).waitFor({ timeout: 5000 });

    await resetSample();
    const languageTrigger = page.locator('.tiptap-editor-code-block-language-trigger').first();
    const languageMenu = page.locator('.tiptap-editor-code-block-language-content');
    const codeCopy = page.locator('.tiptap-code-copy-button').first();
    const readOnlyHtml = await page.getByTestId('html-output').textContent();
    await languageTrigger.click();
    await languageMenu.waitFor({state: 'visible'});
    await page.getByTestId('editable-toggle').evaluate((button) => button.click());
    await page.locator('.ProseMirror[contenteditable="false"]').waitFor({timeout: 5000});
    await languageMenu.waitFor({state: 'detached'});
    if (!(await languageTrigger.isDisabled()) || !(await codeCopy.isEnabled())) {
      throw new Error('editable=false must disable the language control but keep copy available');
    }
    if (!(await page.getByTitle('굵게').isDisabled())) {
      throw new Error('formatting controls should be disabled when editable is false');
    }
    const themeToggle = root.locator('.tiptap-editor-theme-toggle');
    const contentStart = () => editor.evaluate((prose) =>
      prose.getBoundingClientRect().top - prose.closest('.tiptap-editor-root').getBoundingClientRect().top +
      parseFloat(getComputedStyle(prose).paddingBlockStart));
    const assertViewOnlyLayout = async (previousContentStart) => {
      await root.locator('.tiptap-editor-toolbar-frame').waitFor({state: 'detached'});
      const layout = await themeToggle.evaluate((button) => {
        const surface = button.closest('.tiptap-editor-content-box');
        const prose = surface.querySelector('.ProseMirror');
        const buttonBox = button.getBoundingClientRect();
        const proseBox = prose.getBoundingClientRect();
        const style = getComputedStyle(prose);
        const contentRight = proseBox.right - parseFloat(style.paddingInlineEnd);
        const contentTop = proseBox.top + parseFloat(style.paddingBlockStart);
        return {
          rightAligned: Math.abs(buttonBox.right - contentRight) < 0.5,
          topAligned: Math.abs(buttonBox.top - proseBox.top - parseFloat(style.paddingInlineStart)) < 0.5,
          clearsContent: buttonBox.bottom < contentTop,
        };
      });
      if (!layout.rightAligned || !layout.topAligned || !layout.clearsContent ||
          await contentStart() >= previousContentStart) {
        throw new Error('View-only theme toggle must fit the content padding without a toolbar row: ' + JSON.stringify(layout));
      }
    };
    const readOnlyContentStart = await contentStart();
    await page.getByTestId('view-only-toggle').click();
    await page.getByTestId('editable-toggle').click();
    await page.locator('.tiptap-editor-toolbar').waitFor({ state: 'detached', timeout: 5000 });
    await themeToggle.waitFor({ state: 'visible', timeout: 5000 });
    await assertViewOnlyLayout(readOnlyContentStart);
    if (artifactDir) await root.screenshot({path: artifactDir + '/theme-view-only-desktop.png'});
    if ((await languageTrigger.count()) !== 0 || !(await codeCopy.isEnabled()) ||
        await page.getByTestId('html-output').textContent() !== readOnlyHtml) {
      throw new Error('viewOnly must hide the language picker without changing the document or disabling copy');
    }
    await page.getByTestId('view-only-toggle').click();
    await page.locator('.ProseMirror[contenteditable="true"]').waitFor({timeout: 5000});
    if (!(await page.getByTitle('굵게').isEnabled())) {
      throw new Error('formatting controls stayed disabled after returning to editable mode');
    }
    await languageTrigger.click();
    await languageMenu.getByRole('menuitem', {name: 'Bash'}).click();
    await editor.locator('pre code.language-bash').waitFor();
    await resetSample();

    const imageInput = page.locator('.tiptap-editor-file-input');
    await imageInput.setInputFiles([
      {name: 'cancel-first.png', mimeType: 'image/png', buffer: Buffer.from([137, 80, 78, 71])},
      {name: 'second.png', mimeType: 'image/png', buffer: Buffer.from([137, 80, 78, 71])},
    ]);
    const queuedUploadItems = page.locator('.tiptap-editor-upload-status-item');
    await queuedUploadItems.nth(1).waitFor({ timeout: 5000 });
    if (
      (await queuedUploadItems.nth(0).getAttribute('data-status')) !== 'uploading' ||
      (await queuedUploadItems.nth(1).getAttribute('data-status')) !== 'pending'
    ) {
      throw new Error('image upload queue did not expose active and pending states');
    }
    if (!(await page.getByTitle('이미지 업로드 중').isDisabled())) {
      throw new Error('image picker should be disabled while uploads are active');
    }
    await page.waitForFunction(() => {
      const html = document.querySelector('[data-testid="html-output"]')?.textContent ?? '';
      return html.includes('alt="cancel-first.png"') && html.includes('alt="second.png"');
    }, null, {timeout: 10000});
    const uploadedImageOrder = await page.locator('.ProseMirror img:not(.ProseMirror-separator)').evaluateAll((images) =>
      images.slice(-2).map((image) => image.getAttribute('alt')),
    );
    if (uploadedImageOrder.join('|') !== 'cancel-first.png|second.png') {
      throw new Error('sequential uploads changed insertion order: ' + JSON.stringify(uploadedImageOrder));
    }

    await imageInput.setInputFiles({
      name: 'cancel-active.png',
      mimeType: 'image/png',
      buffer: Buffer.from([137, 80, 78, 71]),
    });
    const cancelledUploadItem = page.locator('.tiptap-editor-upload-status-item', { hasText: 'cancel-active.png' });
    await cancelledUploadItem.waitFor({ timeout: 5000 });
    await cancelledUploadItem.getByTitle('업로드 취소').click();
    await cancelledUploadItem.waitFor({ state: 'detached', timeout: 5000 });
    await page.waitForFunction(() =>
      document.querySelector('[data-testid="upload-events"]')?.textContent?.includes('cancel:cancel-active.png'),
    );

    await imageInput.setInputFiles({
      name: 'fail.png',
      mimeType: 'image/png',
      buffer: Buffer.from([137, 80, 78, 71]),
    });
    const failedUploadItem = page.locator('.tiptap-editor-upload-status-item', { hasText: 'fail.png' });
    await failedUploadItem.waitFor({ timeout: 5000 });
    await page.waitForFunction(() =>
      document.querySelector('.tiptap-editor-upload-status-item[data-status="error"]')?.textContent?.includes('Rejected by smoke uploader'),
    );
    await failedUploadItem.getByTitle('알림 닫기').click();
    await failedUploadItem.waitFor({ state: 'detached', timeout: 5000 });

    await page.getByTitle('라이트 테마로 전환').click();
    await page.waitForSelector('.tiptap-editor-root[data-theme="light"]', { timeout: 5000 });
    await page.locator('.tiptap-editor-code-block-language-trigger').first().click();
    const bashLanguageItem = page.locator('.tiptap-editor-code-block-language-item', { hasText: 'Bash' }).first();
    await bashLanguageItem.hover();
    await page.waitForFunction(() => {
      const item = Array.from(document.querySelectorAll('.tiptap-editor-code-block-language-item')).find((element) =>
        element.textContent?.includes('Bash'),
      );
      return item?.hasAttribute('data-highlighted');
    });
    const lightThemeCodeLanguageHoverState = await bashLanguageItem.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        backgroundColor: style.backgroundColor,
        color: style.color,
      };
    });
    if (
      lightThemeCodeLanguageHoverState.backgroundColor !== 'rgb(31, 41, 55)' ||
      lightThemeCodeLanguageHoverState.color !== 'rgb(255, 255, 255)'
    ) {
      throw new Error('light theme code language hover colors are unreadable: ' + JSON.stringify(lightThemeCodeLanguageHoverState));
    }
    await page.keyboard.press('Escape');

    await selectNodeContents(initialParagraph);
    await page.getByTitle('링크', {exact:true}).click();
    await linkInput.fill('/contrast');
    await page.getByRole('button', {name:'적용', exact:true}).click();
    const bodyLink = editor.locator('p a[href="/contrast"]');
    const readLinkContrast = () => bodyLink.evaluate((element) => {
      const luminance = (color) => color.match(/[0-9.]+/g).slice(0, 3)
        .map((channel) => Number(channel) / 255)
        .map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4)
        .reduce((value, channel, index) => value + channel * [0.2126, 0.7152, 0.0722][index], 0);
      const color = getComputedStyle(element).color;
      const background = getComputedStyle(element.closest('.tiptap-editor-content-box')).backgroundColor;
      const [lighter, darker] = [luminance(color), luminance(background)].sort((a, b) => b - a);
      return {color, background, ratio:(lighter + 0.05) / (darker + 0.05)};
    });
    const normalLink = await readLinkContrast();
    await bodyLink.hover();
    await bodyLink.evaluate(async (element) => {
      getComputedStyle(element).color;
      await Promise.allSettled(element.getAnimations().map((animation) => animation.finished));
    });
    const hoveredLink = await readLinkContrast();
    if (normalLink.ratio < 4.5 || hoveredLink.ratio < 4.5 || normalLink.color === hoveredLink.color) {
      throw new Error('light theme body link contrast failed: ' + JSON.stringify({normalLink, hoveredLink}));
    }
    if (artifactDir) await root.screenshot({path:artifactDir + '/light-link-contrast.png'});

    await page.getByTitle('다크 테마로 전환').click();
    await page.waitForSelector('.tiptap-editor-root[data-theme="dark"]', { timeout: 5000 });

    const toolbarBox = await page.locator('.tiptap-editor-toolbar').boundingBox();
    const contentBox = await page.locator('.tiptap-editor-content-box').boundingBox();
    if (!toolbarBox || !contentBox || toolbarBox.width <= 0 || contentBox.width <= 0) {
      throw new Error('editor chrome is not visible');
    }

    await resetSample();
    let visualUploadItem = null;
    if (artifactDir) {
      await imageInput.setInputFiles({
        name: 'visual-upload.png',
        mimeType: 'image/png',
        buffer: Buffer.from([137, 80, 78, 71]),
      });
      visualUploadItem = page.locator('.tiptap-editor-upload-status-item', { hasText: 'visual-upload.png' });
      await visualUploadItem.waitFor({ timeout: 5000 });
      await page.waitForFunction(() => {
        const progress = document.querySelector('.tiptap-editor-upload-status-item [role="progressbar"]');
        return Number(progress?.getAttribute('aria-valuenow')) > 0;
      });
      await selectNodeContents(initialParagraph);
      await page.getByTitle('링크').click();
      await page.screenshot({path: artifactDir + '/desktop-upload-and-link.png', fullPage: true});
      await page.keyboard.press('Escape');
    }

    await page.setViewportSize({width: 390, height: 844});
    await page.waitForTimeout(150);
    const mobileViewportState = await page.evaluate(() => ({
      innerWidth: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
    }));
    if (mobileViewportState.scrollWidth > mobileViewportState.innerWidth) {
      throw new Error('mobile layout overflows the viewport: ' + JSON.stringify(mobileViewportState));
    }
    await selectNodeContents(initialParagraph);
    await page.getByTitle('링크').click();
    await page.getByRole('textbox', { name: '링크 URL' }).fill('https://example.com/mobile');
    if (await page.getByRole('button', { name: '링크 열기', exact: true }).isDisabled()) {
      throw new Error('mobile link action did not accept a safe URL');
    }
    if (artifactDir) {
      await page.screenshot({path: artifactDir + '/mobile-upload-and-link.png', fullPage: true});
    }
    await page.keyboard.press('Escape');
    if (visualUploadItem) {
      await visualUploadItem.getByTitle('업로드 취소').click();
      await visualUploadItem.waitFor({ state: 'detached', timeout: 5000 });
    }

    await page.setViewportSize({width:320, height:720});
    const toolbar = page.locator('.tiptap-editor-toolbar');
    for (const [locale, title, inputName] of [
      ['ko', '링크', '링크 URL'],
      ['en', 'Link', 'Link URL'],
    ]) {
      if (locale === 'en') await page.getByTestId('locale-toggle').click();
      const trigger = page.getByTitle(title, {exact:true});
      await trigger.click();
      await page.getByRole('textbox', {name:inputName, exact:true}).fill('/small-screen');
      const popover = page.locator('.tiptap-editor-popover-content');
      const layout = await popover.evaluate((overlay) => {
        const bounds = overlay.getBoundingClientRect();
        return {
          controlsFit: bounds.left >= 0 && bounds.right <= innerWidth && [...overlay.querySelectorAll('button, input')].every((control) => {
            const rect = control.getBoundingClientRect();
            return rect.left >= bounds.left && rect.right <= bounds.right;
          }),
          pageFits: document.documentElement.scrollWidth <= innerWidth,
        };
      });
      if (!layout.controlsFit || !layout.pageFits) {
        throw new Error('320px link popover is clipped (' + locale + '): ' + JSON.stringify(layout));
      }
      if (artifactDir) {
        await page.screenshot({path:artifactDir + '/mobile-link-320-' + locale + '.png'});
      }
      await page.keyboard.press('Escape');
      await popover.waitFor({state:'hidden'});
    }
    await page.getByTestId('locale-toggle').click();

    const narrowContentStart = await contentStart();
    if (artifactDir) await root.screenshot({path: artifactDir + '/theme-editable-320.png'});
    await page.getByTestId('view-only-toggle').click();
    await toolbar.waitFor({state: 'detached'});
    await assertViewOnlyLayout(narrowContentStart);
    if (artifactDir) await root.screenshot({path: artifactDir + '/theme-view-only-320.png'});
    await themeToggle.focus();
    await themeToggle.press('Enter');
    await page.locator('.tiptap-editor-root[data-theme="light"]').waitFor();
    await themeToggle.click();
    await page.locator('.tiptap-editor-root[data-theme="dark"]').waitFor();
    await page.getByTestId('view-only-toggle').click();

    await page.setViewportSize({width: 1280, height: 900});
    const editorLifecycleUrl = new URL('editor-lifecycle.html', ${JSON.stringify(url)}).href;
    const changeEditor = page.locator('.tiptap-editor-root .ProseMirror');
    const changeEvents = page.getByTestId('change-events');
    await page.goto(editorLifecycleUrl + '?external');
    await changeEditor.getByText('External', {exact: true}).click();
    await page.keyboard.press('End');
    await page.keyboard.insertText(' edited');
    await changeEditor.getByText('External edited', {exact: true}).waitFor();
    if (await changeEvents.textContent() !== JSON.stringify(['<p>External edited</p>']) ||
        await page.getByTestId('external-update-count').textContent() !== '1') {
      throw new Error('the external editor and template must each emit one change');
    }

    await page.goto(editorLifecycleUrl + '?echo');
    await changeEditor.getByText('Seed', {exact: true}).click();
    await page.keyboard.press('End');
    await page.keyboard.insertText('!');
    if (!await changeEditor.evaluate((element) => element.editor.can().undo())) {
      throw new Error('echoing the current document cleared its undo history');
    }
    await page.getByRole('button', {name: 'Replace content'}).click();
    await changeEditor.getByText('Reset', {exact: true}).click();
    if (await changeEditor.evaluate((element) => element.editor.can().undo() || element.editor.can().redo())) {
      throw new Error('replacing content preserved the previous undo or redo history');
    }
    if (await changeEvents.textContent() !== JSON.stringify(['<p>Seed!</p>'])) {
      throw new Error('the content prop or its echo should not emit an additional change');
    }
    // This case checks change emission, independent of caret movement immediately after focus.
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.insertText('Seed!');
    if (await changeEvents.textContent() !== JSON.stringify(['<p>Seed!</p>', '<p>Seed!</p>'])) {
      throw new Error('a real edit after a content replacement must emit even when it matches an older edit');
    }

    await changeEditor.dispatchEvent('compositionstart');
    await changeEditor.evaluate((element) => {
      element.editor.commands.insertContent('한');
      element.editor.commands.insertContent('글');
    });
    if (JSON.parse(await changeEvents.textContent()).length !== 2) {
      throw new Error('an active IME composition emitted a partial change');
    }
    await changeEditor.dispatchEvent('compositionend');
    await page.waitForFunction(() => {
      const events = JSON.parse(document.querySelector('[data-testid="change-events"]').textContent);
      return events.length === 3 && events[2] === '<p>Seed!한글</p>';
    }, null, {timeout: 5000});

    await page.getByRole('button', {name: 'Switch document'}).click();
    if (await changeEditor.textContent() !== 'Seed!한글' ||
        await changeEditor.evaluate((element) => element.editor.can().undo()) ||
        JSON.parse(await changeEvents.textContent()).length !== 3) {
      throw new Error('switching documents with equal content must clear history without emitting a change');
    }

    await page.goto(editorLifecycleUrl + '?uploads');
    await changeEditor.locator('p', {hasText: 'Seed'}).waitFor();
    const uploadEvents = page.getByTestId('upload-events');
    await imageInput.setInputFiles([
      {name: 'late.png', mimeType: 'image/png', buffer: Buffer.from([137, 80, 78, 71])},
      {name: 'queued.png', mimeType: 'image/png', buffer: Buffer.from([137, 80, 78, 71])},
    ]);
    await page.locator('.tiptap-editor-upload-status-item[data-status="uploading"]').waitFor();
    await page.locator('.tiptap-editor-upload-status-item[data-status="pending"]').waitFor();
    await page.getByRole('button', {name: 'Toggle view-only'}).click();
    await changeEditor.and(page.locator('[contenteditable="false"]')).waitFor();
    await queuedUploadItems.first().waitFor({state: 'detached'});
    await page.getByRole('button', {name: 'Toggle view-only'}).click();
    await changeEditor.and(page.locator('[contenteditable="true"]')).waitFor();
    await page.getByRole('button', {name: 'Finish upload'}).click();
    if (await uploadEvents.textContent() !== JSON.stringify(['start:late.png', 'abort:late.png', 'finish:late.png']) ||
        await page.getByTestId('html-output').textContent() !== '<p>Seed</p>' ||
        await changeEditor.locator('img').count() !== 0) {
      throw new Error('an upload cancelled in read-only mode changed the document or started the next upload');
    }

    await page.goto(editorLifecycleUrl + '?uploads');
    await imageInput.setInputFiles([
      {name: 'late.png', mimeType: 'image/png', buffer: Buffer.from([137, 80, 78, 71])},
      {name: 'queued.png', mimeType: 'image/png', buffer: Buffer.from([137, 80, 78, 71])},
    ]);
    await page.locator('.tiptap-editor-upload-status-item[data-status="pending"]').waitFor();
    await page.getByRole('button', {name: 'Switch document'}).click();
    await queuedUploadItems.first().waitFor({state: 'detached'});
    await imageInput.setInputFiles({
      name: 'new-document.png', mimeType: 'image/png', buffer: Buffer.from([137, 80, 78, 71]),
    });
    await changeEditor.locator('img[alt="new-document.png"]').waitFor();
    await page.getByRole('button', {name: 'Finish upload'}).click();
    if (await uploadEvents.textContent() !== JSON.stringify([
      'start:late.png', 'abort:late.png', 'start:new-document.png', 'finish:late.png',
    ]) || await changeEditor.locator('img').count() !== 1) {
      throw new Error('an upload from the previous document changed or blocked the current document');
    }

    await page.goto(editorLifecycleUrl + '?mermaid');
    const diagrams = changeEditor.locator('.tiptap-mermaid-preview > svg');
    const startLabel = diagrams.first().getByText('Start', {exact: true});
    await startLabel.waitFor({timeout: 15000});
    await diagrams.first().getByText('Finish', {exact: true}).waitFor();
    if (await startLabel.evaluate((label) => getComputedStyle(label).color) !== 'rgb(51, 51, 51)') {
      throw new Error('dark editor theme overrides the Mermaid label color');
    }
    const linkPath = await diagrams.first().locator('path.flowchart-link').getAttribute('d');
    if (!linkPath) throw new Error('Mermaid did not draw a connection between the nodes');
    const mathDiagram = diagrams.nth(1);
    await mathDiagram.getByText('Result', {exact: true}).waitFor();
    const equation = mathDiagram.locator('.katex math');
    await equation.waitFor();
    const exponent = await equation.locator('msup').textContent();
    if (exponent !== 'x2' || await equation.textContent() !== 'x2+1' ||
        await changeEditor.locator('.tiptap-mermaid-error').count()) {
      throw new Error('Mermaid did not render the expected KaTeX equation');
    }
    if (artifactDir) {
      await page.screenshot({path: artifactDir + '/mermaid-diagrams.png', fullPage: true});
    }

    await smokeMarkdown(browser, ${JSON.stringify(url)}, artifactDir);
    await smokeDocumentFiles(browser, ${JSON.stringify(url)}, artifactDir);
    await smokeMobileToolbar(browser, ${JSON.stringify(url)}, artifactDir);
    await smokeCodeTheme(browser, ${JSON.stringify(url)}, artifactDir);
    await smokeShowcase(browser, ${JSON.stringify(url)}, artifactDir);
    await browser.close();
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: sampleRoot,
    encoding: 'utf8',
  });
  if (result.status !== 0) {
    throw new Error(`browser smoke failed\nstdout:\n${result.stdout}\nstderr:\n${result.stderr}`);
  }
}

if (!isDemo) fs.rmSync(sampleRoot, {recursive: true, force: true});
fs.mkdirSync(path.join(sampleRoot, 'src'), {recursive: true});
if (smokeArtifactDir) fs.mkdirSync(smokeArtifactDir, {recursive: true});
fs.writeFileSync(path.join(sampleRoot, 'package.json'), `${JSON.stringify(packageJson, null, 2)}\n`);

const showcaseRoot = path.join(repoRoot, 'scripts', 'fixtures', 'showcase');
fs.cpSync(path.join(showcaseRoot, 'src'), path.join(sampleRoot, 'src'), {recursive: true});
fs.copyFileSync(path.join(showcaseRoot, 'index.html'), path.join(sampleRoot, isDemo ? 'index.html' : 'editor-showcase.html'));
fs.copyFileSync(
  path.join(repoRoot, 'docs', 'readme', 'editor-preview.png'),
  path.join(sampleRoot, 'src', 'showcase-image.png'),
);

if (!isDemo) {
  fs.writeFileSync(
    path.join(sampleRoot, 'index.html'),
    '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>html,body,#root{margin:0;min-width:0}main{box-sizing:border-box;width:100%}output{overflow-wrap:anywhere}</style><div id="root"></div><script type="module" src="/src/main.tsx"></script>\n',
  );
  fs.writeFileSync(
    path.join(sampleRoot, 'editor-lifecycle.html'),
    '<div id="root"></div><script type="module" src="/src/editor-lifecycle.tsx"></script>\n',
  );
  fs.writeFileSync(
    path.join(sampleRoot, 'markdown-editor.html'),
    '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><div id="root"></div><script type="module" src="/src/markdown-editor.tsx"></script>\n',
  );
  for (const fixture of ['editor-lifecycle.tsx', 'markdown-editor.tsx']) {
    fs.copyFileSync(path.join(repoRoot, 'scripts', 'fixtures', fixture), path.join(sampleRoot, 'src', fixture));
  }
}
fs.writeFileSync(
  path.join(sampleRoot, 'tsconfig.json'),
  JSON.stringify(
    {
      compilerOptions: {
        target: 'ES2022',
        useDefineForClassFields: true,
        lib: ['ES2022', 'DOM', 'DOM.Iterable'],
        allowJs: false,
        skipLibCheck: true,
        esModuleInterop: true,
        allowSyntheticDefaultImports: true,
        strict: true,
        forceConsistentCasingInFileNames: true,
        module: 'ESNext',
        moduleResolution: 'Bundler',
        isolatedModules: true,
        verbatimModuleSyntax: true,
        erasableSyntaxOnly: true,
        noUnusedLocals: true,
        noUnusedParameters: true,
        noEmit: true,
        jsx: 'react-jsx',
      },
      include: ['src'],
      references: [],
    },
    null,
    2,
  ),
);
fs.writeFileSync(
  path.join(sampleRoot, 'vite.config.ts'),
  `import { defineConfig } from 'vite';\nimport react from '@vitejs/plugin-react';\n\nexport default defineConfig({ plugins: [react()] });\n`,
);

run(process.execPath, [bin, 'add', '--cwd', sampleRoot, '--path', targetPath, '--overwrite'], {
  cwd: repoRoot,
});

const mutatedPackageJson = JSON.parse(fs.readFileSync(path.join(sampleRoot, 'package.json'), 'utf8'));
for (const name of ['@tiptap/react', 'radix-ui', 'lowlight', 'mermaid']) {
  if (!mutatedPackageJson.dependencies?.[name]) throw new Error(`CLI did not add dependency: ${name}`);
}
if (mutatedPackageJson.dependencies['react-icons'] || mutatedPackageJson.dependencies['@radix-ui/react-icons']) {
  throw new Error('icon runtime dependency leaked into sample package.json');
}

if (isDemo) {
  run('npm', ['install', '--silent']);
  const server = spawn('npm', ['run', 'dev', '--', '--host', '0.0.0.0', '--port', '6197', ...process.argv.slice(3)], {
    cwd: sampleRoot,
    stdio: 'inherit',
  });
  const code = await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.once('exit', (exitCode) => resolve(exitCode ?? 0));
  });
  process.exit(code);
}

const initialContent = String.raw`
<h1>Editor smoke</h1>
<p>Initial paragraph</p>
<table><tbody><tr><th><p>Concept</p></th><th><p>Description</p></th></tr><tr><td><p><strong>Table</strong></p></td><td><p>Rich node</p></td></tr></tbody></table>
<pre><code class="language-python">print('hello')</code></pre>
<blockquote><p>Quote smoke</p></blockquote>
<callout><p>Callout smoke</p></callout>
<p>Inline formula: <span data-type="inline-math" data-latex="E=mc^2"></span></p>
<div data-type="block-math" data-latex="\frac{a}{b}=\sqrt{x^2+y^2}"></div>
`;
const escapedContent = JSON.stringify(initialContent);
fs.writeFileSync(
  path.join(sampleRoot, 'src', 'main.tsx'),
  `import { useState } from 'react';\nimport { createRoot } from 'react-dom/client';\nimport { TiptapEditor, type TiptapImageUploadHandler } from './components/TiptapEditor';\nimport './components/TiptapEditor/TiptapEditor.css';\n\nconst initialContent = ${escapedContent};\nconst uploadedImageDataUrl = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';\n\nfunction App() {\n  const [html, setHtml] = useState(initialContent);\n  const [sourceContent, setSourceContent] = useState(initialContent);\n  const [editorKey, setEditorKey] = useState(0);\n  const [locale, setLocale] = useState<'ko' | 'en'>('ko');\n  const [editable, setEditable] = useState(true);\n  const [viewOnly, setViewOnly] = useState(false);\n  const [uploadEvents, setUploadEvents] = useState<string[]>([]);\n\n  const loadEditor = (nextContent: string) => {\n    setSourceContent(nextContent);\n    setHtml(nextContent);\n    setEditable(true);\n    setViewOnly(false);\n    setEditorKey((current) => current + 1);\n  };\n\n  const handleImageUpload: TiptapImageUploadHandler = (file, onProgress, signal) =>\n    new Promise((resolve, reject) => {\n      let progress = 0;\n      const intervalMs = file.name.includes('cancel') || file.name.includes('visual') ? 800 : 160;\n      setUploadEvents((events) => [...events, 'start:' + file.name]);\n\n      const finish = (callback: () => void) => {\n        window.clearInterval(timer);\n        signal?.removeEventListener('abort', handleAbort);\n        callback();\n      };\n      const handleAbort = () =>\n        finish(() => {\n          setUploadEvents((events) => [...events, 'cancel:' + file.name]);\n          reject(new DOMException('Upload cancelled', 'AbortError'));\n        });\n      const timer = window.setInterval(() => {\n        progress += 25;\n        onProgress?.({progress});\n\n        if (file.name.includes('fail') && progress >= 50) {\n          finish(() => reject(new Error('Rejected by smoke uploader')));\n          return;\n        }\n        if (progress >= 100) {\n          finish(() => {\n            setUploadEvents((events) => [...events, 'complete:' + file.name]);\n            resolve(uploadedImageDataUrl);\n          });\n        }\n      }, intervalMs);\n\n      signal?.addEventListener('abort', handleAbort, {once: true});\n    });\n\n  return (\n    <main style={{ padding: 24, background: '#101217', minHeight: '100vh' }}>\n      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>\n        <button type=\"button\" data-testid=\"locale-toggle\" onClick={() => setLocale((current) => (current === 'ko' ? 'en' : 'ko'))}>Toggle locale</button>\n        <button type=\"button\" data-testid=\"sample-reset\" onClick={() => loadEditor(initialContent)}>Reset sample</button>\n        <button type=\"button\" data-testid=\"empty-reset\" onClick={() => loadEditor('')}>Empty editor</button>\n        <button type=\"button\" data-testid=\"editable-toggle\" onClick={() => setEditable((current) => !current)}>Toggle editable</button>\n        <button type=\"button\" data-testid=\"view-only-toggle\" onClick={() => setViewOnly((current) => !current)}>Toggle view only</button>\n      </div>\n      <TiptapEditor\n        key={editorKey}\n        documentToolbar\n        content={sourceContent}\n        locale={locale}\n        editable={editable}\n        viewOnly={viewOnly}\n        defaultTheme=\"dark\"\n        density={{ fontScale: 0.9, spacingScale: 0.8, componentScale: 0.8 }}\n        experimentalStyle\n        onImageUpload={handleImageUpload}\n        onChange={(payload) => setHtml(payload.html)}\n      />\n      <output data-testid=\"html-output\" style={{ display: 'block', whiteSpace: 'pre-wrap', marginTop: 24 }}>\n        {html}\n      </output>\n      <output data-testid=\"upload-events\" style={{ display: 'block', whiteSpace: 'pre-wrap' }}>\n        {uploadEvents.join('|')}\n      </output>\n    </main>\n  );\n}\n\ncreateRoot(document.getElementById('root')!).render(<App />);\n`,
);

run('npm', ['install', '--silent']);
run('npm', ['run', 'build']);
run('npm', ['install', '-D', 'playwright@^1.56.0', '--silent']);
run('npx', ['playwright', 'install', 'chromium']);
fs.copyFileSync(path.join(repoRoot, 'scripts/fixtures/ssr-theme-smoke.mjs'), path.join(sampleRoot, 'ssr-theme-smoke.mjs'));
run(process.execPath, ['ssr-theme-smoke.mjs']);

const vitePort = await getFreePort();
const viteUrl = `http://127.0.0.1:${vitePort}/`;
const server = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', String(vitePort), '--strictPort'], {
  cwd: sampleRoot,
  stdio: ['ignore', 'pipe', 'pipe'],
  detached: true,
});
let serverOutput = '';
server.stdout.on('data', (chunk) => {
  serverOutput += chunk.toString();
});
server.stderr.on('data', (chunk) => {
  serverOutput += chunk.toString();
});

try {
  await waitForHttp(viteUrl);
  smokeWithPlaywright(viteUrl);
  console.log('[smoke-vite] CLI package mutation, Vite build, CSS isolation, editing, upload, responsive, and theme smoke passed.');
} catch (error) {
  throw new Error(`${error instanceof Error ? error.message : String(error)}\nVite output:\n${serverOutput}`);
} finally {
  if (server.pid) {
    try {
      process.kill(-server.pid, 'SIGTERM');
    } catch {
      server.kill('SIGTERM');
    }
    await new Promise((resolve) => {
      const forceKill = setTimeout(() => {
        try {
          process.kill(-server.pid, 'SIGKILL');
        } catch {
          server.kill('SIGKILL');
        }
        resolve(undefined);
      }, 2000);
      server.once('exit', () => {
        clearTimeout(forceKill);
        resolve(undefined);
      });
    });
  }
}
