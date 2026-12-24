import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createElement} from 'react';
import {renderToString} from 'react-dom/server';
import {createServer} from 'vite';

const cases = {
  system: {viewOnly: true, themeOptions: {value: 'system', systemThemes: {dark: 'night'}, themes: {night: {base: 'dark'}}}},
  manual: {themeOptions: {defaultValue: 'dark'}},
};

const server = await createServer({
  server: {host: '127.0.0.1', port: 0},
  plugins: [{
    name: 'ssr-theme-fixture',
    configureServer(vite) {
      vite.middlewares.use('/hydrate', async (req, res, next) => {
        try {
          const props = cases[new URL(req.url, 'http://localhost').searchParams.get('mode')];
          const {TiptapEditor} = await vite.ssrLoadModule('/src/components/TiptapEditor/index.ts');
          const markup = renderToString(createElement(TiptapEditor, props));
          const html = `<!doctype html><div id="app">${markup}</div><script type="application/json" id="props">${JSON.stringify(props)}</script><script type="module">
            import {createElement} from 'react';
            import {hydrateRoot} from 'react-dom/client';
            import {TiptapEditor} from '/src/components/TiptapEditor/index.ts';
            hydrateRoot(document.querySelector('#app'), createElement(TiptapEditor, JSON.parse(document.querySelector('#props').textContent)));
          </script>`;
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end(await vite.transformIndexHtml('/hydrate', html));
        } catch (error) {
          next(error);
        }
      });
    },
  }],
});

let browser;
try {
  await server.listen();
  const ssrModule = await server.ssrLoadModule('/src/components/TiptapEditor/index.ts');
  assert.throws(() => ssrModule.markdownToDocument('# Heading'), /DOM environment/);
  assert.throws(() => ssrModule.jsonToMarkdown('{"type":"doc","content":[]}'), /DOM environment/);
  const url = server.resolvedUrls.local[0];
  browser = await chromium.launch();
  for (const mode of Object.keys(cases)) {
    const page = await browser.newPage({colorScheme: mode === 'manual' ? 'dark' : 'light'});
    if (mode === 'manual') {
      await page.context().addCookies([{name: 'tiptap-editor-theme', value: 'light', url}]);
    }
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    const response = await page.goto(url + 'hydrate?mode=' + mode);
    assert.match(await response.text(), /data-theme="dark"/);
    await page.locator('.ProseMirror').waitFor();
    await page.locator('.tiptap-editor-root[data-theme="light"][data-theme-name="light"]').waitFor();
    if (mode === 'system') {
      await page.emulateMedia({colorScheme: 'dark'});
      await page.locator('[data-theme="dark"][data-theme-name="night"]').waitFor();
    }
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser?.close();
  await server.close();
}
