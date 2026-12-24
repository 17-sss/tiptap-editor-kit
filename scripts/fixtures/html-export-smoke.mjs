import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

async function downloadDocument(page, format = 'html') {
  await page.getByRole('button', {name: 'Save as', exact: true}).click();
  const dialog = page.getByRole('dialog', {name: 'Save as'});
  await dialog.getByLabel('Format').selectOption(format);
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    dialog.getByRole('button', {name: 'Download', exact: true}).click(),
  ]);
  return {name: file.suggestedFilename(), buffer: await readFile(await file.path()), mimeType: 'application/octet-stream'};
}

async function standalone(page, file, check) {
  const viewer = await page.context().browser().newPage({viewport: page.viewportSize(), offline: true});
  try {
    viewer.setDefaultTimeout(5000);
    await viewer.setContent(file.buffer.toString());
    assert.equal(await viewer.locator('script, link[rel=stylesheet], [contenteditable], button').count(), 0);
    await check(viewer, viewer.locator('[data-tiptap-document]'));
  } finally {
    await viewer.close();
  }
}

async function openFile(page, file) {
  await page.reload();
  const open = page.getByRole('button', {name: 'Open', exact: true});
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), open.click()]);
  await chooser.setFiles(file);
}

async function waitForStyles(editor) {
  await editor.evaluate(el => Promise.allSettled(el.getAnimations({subtree: true}).map(animation => animation.finished)));
}

export async function htmlHeadingAnchors(page, fixture) {
  await page.goto(fixture + '?files');
  const editor = page.locator('.ProseMirror');
  await editor.evaluate(({editor}) => editor.commands.setContent(
    '<p><a href="#title" target="_self">host</a> <a href="#/notes" target="_blank">route</a></p>',
  ));
  await page.getByRole('button', {name: 'Toggle view only'}).click();
  assert.equal(await editor.getByText('host').getAttribute('href'), '#title');
  assert.equal(await editor.getByText('route').getAttribute('target'), '_blank');
  await editor.getByText('host').click();
  assert.equal(new URL(page.url()).hash, '#title');
  await page.goto(fixture + '?files');
  await page.getByRole('button', {name: 'Toggle view only'}).click();
  const ids = ['title', 'head', 'body', 'name', 'links', 'location', 'forms', 'action', 'images', 'style', 'id',
    'tiptap-heading-title', '한글.2', 'contents'];
  const hrefs = ids.map(id => id === 'title' ? '#%74itle' : '#' + encodeURIComponent(id));
  const source = '<p>' + hrefs.map((href, i) => `<a href="${href}">jump ${i}</a>`).join(' ') + '</p>' +
    ids.map(id => `<h2 id="${id}">${id}</h2>`).join('') + '<p>End</p>';
  const verify = async () => {
    await editor.getByText('End', {exact: true}).waitFor();
    const doc = await editor.evaluate(({editor}) => editor.getJSON());
    assert.deepEqual(doc.content.filter(n => n.type === 'heading').map(n => n.attrs.id), ids);
    assert.deepEqual(doc.content[0].content.filter(n => n.marks).map(n => n.marks[0].attrs.href), hrefs);
  };
  await openFile(page, {name: 'anchors.html', mimeType: 'text/html', buffer: Buffer.from(source)});
  await verify();
  for (const format of ['markdown', 'html', 'json', 'html']) {
    const file = await downloadDocument(page, format);
    if (format === 'markdown') {
      const source = file.buffer.toString();
      assert.match(source, /href="#tiptap-heading-%74itle"/);
      assert.match(source, /id="tiptap-heading-title"/);
      assert.ok(source.includes('[jump 13](#contents)'));
    }
    if (format === 'html') await standalone(page, file, async (viewer, root) => {
      const targets = await root.locator('a').evaluateAll(links => links.map(link =>
        document.getElementById(decodeURIComponent(link.hash.slice(1)))?.textContent));
      assert.deepEqual(targets, ids);
      assert.equal(await root.locator('h2#title, h2#head').count(), 0);
      assert.equal(await root.locator('h2#contents').count(), 1);
      await root.getByText('jump 0', {exact: true}).click();
      assert.equal(await viewer.locator(':target').textContent(), 'title');
    });
    await openFile(page, file);
    await verify();
  }
}

export async function htmlImageResize(page, fixture) {
  await page.goto(fixture + '?files');
  const editor = page.locator('.ProseMirror');
  const image = editor.locator('img[alt="Drag"]');
  await editor.evaluate(({editor}) => {
    const src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';
    editor.commands.setContent(`<img src="${src}" width="480" height="240" alt="Drag"><p>End</p>`);
    editor.commands.closeHistoryGroup();
  });
  const dimensions = () => editor.evaluate(({editor}) => {
    const {width, height} = editor.state.doc.firstChild.attrs;
    return [width, height];
  });
  await image.click();
  const handle = editor.locator('[data-resize-handle="bottom-right"]');
  await handle.hover();
  const {x, y, width, height} = await handle.boundingBox();
  await page.mouse.down();
  await page.mouse.move(x + width / 2 - 100, y + height / 2 - 50);
  await page.mouse.up();
  assert.deepEqual(await dimensions(), [380, 190]);
  await editor.press('ControlOrMeta+z');
  assert.deepEqual(await dimensions(), [480, 240]);
  await editor.press('ControlOrMeta+Shift+z');
  assert.deepEqual(await dimensions(), [380, 190]);
  const file = await downloadDocument(page);
  await openFile(page, file);
  await image.waitFor();
  assert.deepEqual(await dimensions(), [380, 190]);
  await page.setViewportSize({width: 320, height: 740});
  for (const editable of [true, false]) {
    if (!editable) await page.getByText('Toggle view only').click();
    await waitForStyles(editor);
    const box = await image.boundingBox();
    assert.ok(box.width < 320 && Math.abs(box.height - box.width / 2) < 1, 'resize box scales to the viewport');
    assert.deepEqual(await dimensions(), [380, 190]);
  }
}

export async function htmlImageSizes(page, fixture, artifactDir) {
  await page.goto(fixture + '?files');
  const editor = page.locator('.ProseMirror');
  const src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';
  await editor.evaluate(({editor}, src) => editor.commands.setContent([
    `<img src="${src}" width="210" height="105" alt="Resized">`,
    `<img src="${src}" height="72" style="text-align:right" alt="Height only">`,
    `<img src="${src}" width="600" height="180" alt="Wide">`,
    `<p>Inline <img src="${src}" width="28" alt="Inline"> end</p>`,
  ].join('')), src);
  await editor.locator('img[alt="Resized"]').click();
  await page.getByRole('button', {name: 'Justify', exact: true}).click();
  await editor.locator('img[style*="justify"]').waitFor();
  await waitForStyles(editor);
  const original = await editor.evaluate(({editor}) => editor.getJSON());
  const sizes = root => root.locator('img').evaluateAll(async images => {
    await Promise.all(images.map(image => image.decode()));
    return images.map(image => [image.width, image.height]);
  });
  const expected = await sizes(editor);
  assert.deepEqual(expected, [[210, 105], [72, 72], [600, 180], [28, 28]]);
  const file = await downloadDocument(page);
  await standalone(page, file, async (viewer, root) => {
    assert.deepEqual(await sizes(root), expected);
    assert.equal(await root.locator('img[alt="Resized"]').evaluate(img => getComputedStyle(img).objectFit), 'contain');
    await viewer.setViewportSize({width: 320, height: 720});
    const narrow = await sizes(root);
    assert.deepEqual(narrow.slice(0, 2), expected.slice(0, 2));
    assert.ok(narrow[2][0] <= 288 && Math.abs(narrow[2][1] - narrow[2][0] * .3) < 1);
    assert.equal(await viewer.evaluate(() => document.documentElement.scrollWidth), 320);
    if (artifactDir) await viewer.screenshot({path: artifactDir + '/html-image-sizes.png'});
  });
  await openFile(page, file);
  await editor.getByText('Inline', {exact: false}).first().waitFor();
  assert.deepEqual(await editor.evaluate(({editor}) => editor.getJSON()), original);
}

export async function htmlTaskAlignment(page, fixture, artifactDir) {
  await page.goto(fixture + '?files');
  const editor = page.locator('.ProseMirror');
  await editor.evaluate(({editor}) => editor.commands.setContent(
    '<ul data-type="taskList">' +
    '<li data-type="taskItem" data-checked="true"><p>Finished</p></li>' +
    '<li data-type="taskItem" data-checked="false"><p>Next</p></li>' +
    '<li data-type="taskItem" data-checked="false"><p>Parent</p>' +
    '<ul data-type="taskList"><li data-type="taskItem"><p>' + 'nested'.repeat(24) + '</p></li></ul></li></ul>',
  ));
  for (const [label, action] of [['Finished', 'Align right'], ['Next', 'Align center']]) {
    await editor.getByText(label, {exact: true}).click();
    await page.getByRole('button', {name: action, exact: true}).click();
  }
  const original = await editor.evaluate(({editor}) => editor.getJSON());
  const check = async root => {
    const offsets = await root.locator('ul[data-type=taskList] > li').evaluateAll(items => items.map(li => {
      const {right} = li.getBoundingClientRect();
      const label = li.querySelector('label').getBoundingClientRect();
      const start = label.right + parseFloat(getComputedStyle(li).columnGap);
      const range = document.createRange();
      range.selectNodeContents(li.querySelector('p'));
      const text = range.getBoundingClientRect();
      const first = range.getClientRects()[0];
      const vertical = (label.top + label.bottom - first.top - first.bottom) / 2;
      return {right: right - text.right, center: text.right + text.left - start - right, width: label.width, vertical};
    }));
    assert.ok(Math.abs(offsets[0].right) < 2 && Math.abs(offsets[1].center) < 2, JSON.stringify(offsets));
    assert.deepEqual(offsets.map(item => item.width), [18, 18, 18, 18]);
    assert.ok(offsets.every(item => Math.abs(item.vertical) < 2), JSON.stringify(offsets));
  };
  await check(editor);
  const file = await downloadDocument(page);
  await standalone(page, file, async (viewer, root) => {
    await check(root);
    if (artifactDir) await root.screenshot({path: artifactDir + '/html-tasks.png'});
    await viewer.setViewportSize({width: 320, height: 650});
    await check(root);
    assert.equal(await viewer.evaluate(() => document.documentElement.scrollWidth), 320);
  });
  for (const saved of [file, await downloadDocument(page, 'markdown')]) {
    await openFile(page, saved);
    await editor.getByText('Finished', {exact: true}).waitFor();
    assert.deepEqual(await editor.evaluate(({editor}) => editor.getJSON()), original);
    await check(editor);
  }
}

export async function htmlLayout(page, fixture, artifactDir) {
  await page.setViewportSize({width: 984, height: 1024});
  await page.goto(fixture + '?files');
  const editor = page.locator('.ProseMirror');
  const source = [
    '<h1>Saved page</h1><h2>Details</h2>',
    '<p>  leading   spaces  </p><p></p>',
    '<p><span style="color:rgb(255, 255, 255)">Light ink</span></p>',
    '<ul data-type="taskList"><li data-type="taskItem" data-checked="true"><p>Checked</p></li></ul>',
    '<blockquote><p>Quote</p></blockquote>',
    '<callout data-border-width="3px" data-border-color="#4680cf"><p>Note</p></callout>',
    '<table style="text-align:right"><tr><th colwidth="160">Name</th><th colwidth="140">Status</th></tr>',
    '<tr><td colwidth="160">Apple</td><td colwidth="140">Ready</td></tr></table>',
    '<img width="100" alt="Center" style="text-align:center" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==">',
    '<table style="text-align:center"><tr><th colspan="2" colwidth="360,400">Wide</th></tr>',
    '<tr><td colwidth="360">Left</td><td colwidth="400">Right</td></tr></table>',
    '<p>Inline <span data-type="inline-math" data-latex="' + 'x^2+'.repeat(35) + '1"></span> tail</p>',
    '<div data-type="block-math" data-latex="' + 'x^2+'.repeat(35) + '1"></div>',
  ].join('');
  await editor.evaluate(({editor}, html) => editor.commands.setContent(html, {parseOptions: {preserveWhitespace: 'full'}}), source);
  const original = await editor.evaluate(({editor}) => editor.getJSON());
  const styles = (root) => root.evaluate(el => {
    function css(selector, ...keys) {
      const style = getComputedStyle(el.querySelector(selector));
      return keys.map(key => style[key]);
    }
    return {
      title: css('h1', 'fontWeight', 'fontSize', 'borderBottomWidth'),
      subtitle: css('h2', 'fontSize', 'lineHeight'),
      spaces: el.querySelector('p').innerText,
      blank: el.querySelector('p:empty, p:has(> br:only-child)').getBoundingClientRect().height,
      task: css('li', 'display', 'listStyleType'),
      checked: css('input:checked', 'borderRadius', 'width'),
      quote: css('blockquote', 'borderLeftWidth', 'backgroundImage'),
      callout: css('callout, [data-tiptap-custom-node="callout"]', 'borderWidth', 'borderColor', 'borderRadius', 'backgroundColor'),
      table: css('th', 'padding', 'color'),
      image: css('img[alt="Center"]', 'borderRadius', 'width'),
    };
  });
  for (const theme of ['dark', 'light']) {
    if (theme === 'light') await page.getByTitle('Switch to light theme').click();
    await page.locator('.tiptap-editor-root[data-theme="' + theme + '"]').waitFor();
    const file = await downloadDocument(page);
    const toggle = page.getByText('Toggle view only');
    await toggle.click();
    await page.locator('.ProseMirror[contenteditable=false]').waitFor();
    await waitForStyles(editor);
    const expected = await styles(editor);
    await standalone(page, file, async (viewer, root) => {
      assert.deepEqual(await styles(root), expected, theme);
      assert.ok(await root.evaluate(el => {
        const ink = el.querySelector('p span');
        const image = el.querySelector('img[alt="Center"]').getBoundingClientRect();
        const bounds = el.querySelector('h1').getBoundingClientRect();
        const table = el.querySelector('table').getBoundingClientRect();
        return [document.body, el].every(node => getComputedStyle(node).backgroundColor === 'rgba(0, 0, 0, 0)') &&
          getComputedStyle(ink).backgroundColor !== 'rgba(0, 0, 0, 0)' &&
          Math.abs(image.left + image.right - bounds.left - bounds.right) < 2 &&
          Math.abs(table.right - bounds.right) < 2 && table.width === 300;
      }), theme + ' paper, light text and object alignment');
      if (artifactDir) await viewer.screenshot({path: artifactDir + '/html-' + theme + '.png', fullPage: true});
      await viewer.setViewportSize({width: 360, height: 780});
      const scroll = root.getByRole('region', {name: 'Scrollable table'}).last();
      assert.deepEqual(await scroll.locator('td').evaluateAll(cells => cells.map(cell => cell.clientWidth)), [360, 400]);
      assert.ok(await scroll.evaluate(el => el.scrollWidth === 760 && el.clientWidth < 360 && el.scrollLeft === 0));
      // Capture the initial layout before keyboard scrolling starts animating.
      if (artifactDir) await viewer.screenshot({path: artifactDir + '/html-mobile-' + theme + '.png', fullPage: true});
      await scroll.focus();
      await viewer.keyboard.press('ArrowRight');
      await viewer.waitForFunction(() => document.activeElement.scrollLeft > 0);
      for (const type of ['inline-math', 'block-math']) {
        assert.ok(await root.locator('[data-type="' + type + '"]').evaluate(el => {
          el.scrollLeft = 100;
          return el.scrollLeft > 0 && el.clientWidth < 360;
        }), type + ' scrolls inside the page');
      }
      assert.equal(await viewer.evaluate(() => document.documentElement.scrollWidth), 360);
    });
    await toggle.click();
    await openFile(page, file);
    await editor.getByText('Saved page').waitFor();
    assert.deepEqual(await editor.evaluate(({editor}) => editor.getJSON()), original);
  }
}

export async function htmlColors(page, fixture, artifactDir) {
  await page.goto(fixture + '?files');
  const editor = page.locator('.ProseMirror');
  await editor.evaluate(({editor}) => editor.commands.setContent([
    '<p><span style="color: rgb(255, 255, 255)"><strong>White</strong> <em>ink</em></span></p>',
    '<p><mark data-color="#202020">Dark highlight</mark> <mark data-color="#ffff00">Yellow</mark></p>',
    '<p><span style="color: rgb(36,49,165)"><mark data-color="#ff0">Blue on yellow</mark></span></p>',
    '<blockquote><h2>Section</h2><p><strong>Quote</strong> <a href="https://example.com">Link</a></p></blockquote>',
    '<table><tr><th><strong>Header</strong></th></tr><tr><td><h3>Cell</h3><p><code>inline</code></p></td></tr></table>',
    '<callout data-background-color="#222222"><p><strong>Dark note</strong></p></callout>',
    '<callout data-background-color="#ffffaa"><p>Light note</p></callout>',
    '<p>End</p>',
  ].join('')));
  const original = await editor.evaluate(({editor}) => editor.getJSON());
  // Earlier HTML exports normalized the color picker's hex value to rgb().
  await editor.getByText('Blue on yellow').click();
  await page.getByRole('button', {name: 'Clear text color'}).waitFor();
  assert.equal(await page.getByLabel('Text color', {exact: true}).inputValue(), '#2431a5');
  assert.equal(await page.getByLabel('Highlight', {exact: true}).inputValue(), '#ffff00');
  const colors = root => root.locator('blockquote h2, blockquote strong, blockquote a, td h3, td code')
    .evaluateAll(nodes => nodes.map(el => {
      const {color, backgroundColor} = getComputedStyle(el);
      return [color, backgroundColor];
    }));
  for (const theme of ['dark', 'light']) {
    if (theme === 'light') await page.getByTitle('Switch to light theme').click();
    await waitForStyles(editor);
    const file = await downloadDocument(page);
    await standalone(page, file, async (viewer, root) => {
      assert.deepEqual(await colors(root), await colors(editor));
      assert.deepEqual(await root.locator('span strong, span em').evaluateAll(nodes =>
        nodes.map(el => getComputedStyle(el).color)), ['rgb(255, 255, 255)', 'rgb(255, 255, 255)']);
      assert.equal(await root.getByText('Blue on yellow').evaluate(el => getComputedStyle(el).color), 'rgb(36, 49, 165)');
      for (const [selector, light] of [['th strong', true], ['p > mark:first-child', true], ['p > mark:last-child', false],
        ['callout strong', true], ['callout:last-of-type p', false]]) {
        const color = await root.locator(selector).evaluate(el => getComputedStyle(el).color);
        assert.ok(color.match(/\d+/g).every(channel => (Number(channel) > 150) === light), theme + ' ' + selector + ' ' + color);
      }
      if (artifactDir) await viewer.screenshot({path: artifactDir + '/html-colors-' + theme + '.png'});
    });
    await openFile(page, file);
    await editor.getByText('End', {exact: true}).waitFor();
    assert.deepEqual(await editor.evaluate(({editor}) => editor.getJSON()), original);
  }
}

export async function htmlGradientInk(page, fixture, artifactDir) {
  await page.goto(fixture + '?files');
  const editor = page.locator('.ProseMirror');
  const text = '<span style="color:#000">Black</span> <mark data-color="rgba(255,255,255,0.1)">Mist</mark>';
  const source = '<blockquote><p style="text-align:right">' + text + ' <span style="color:#777">Gray</span></p></blockquote>' +
    '<table><tr><th>' + text + '</th></tr></table><p>End</p>';
  await editor.evaluate((el, html) => {
    el.style.setProperty('--tiptap-blockquote-bg', 'linear-gradient(90deg, white 5%, black 25%)');
    el.style.setProperty('--tiptap-table-bg', 'linear-gradient(90deg, rgb(0,0,0), #111)');
    el.editor.commands.setContent(html);
  }, source);
  const original = await editor.evaluate(({editor}) => editor.getJSON());
  const file = await downloadDocument(page);
  await standalone(page, file, async (viewer, root) => {
    const white = 'rgb(255, 255, 255)';
    assert.deepEqual(await root.locator('span').evaluateAll(nodes => nodes.map(el =>
      getComputedStyle(el).backgroundColor)), [white, white, white]);
    const [quote, header] = await root.locator('mark').evaluateAll(nodes => nodes.map(el => {
      const {color, backgroundColor, backgroundImage} = getComputedStyle(el);
      return {color, backgroundColor, layered: backgroundImage !== 'none'};
    }));
    assert.deepEqual(quote, {color: 'rgb(17, 17, 17)', backgroundColor: white, layered: true});
    assert.deepEqual(header, {color: white, backgroundColor: 'rgba(255, 255, 255, 0.1)', layered: false});
    if (artifactDir) await root.screenshot({path: artifactDir + '/html-gradient-ink.png'});
  });
  await openFile(page, file);
  await editor.getByText('End').waitFor();
  assert.deepEqual(await editor.evaluate(({editor}) => editor.getJSON()), original);
}

export async function htmlTranslucentHighlights(page, fixture, artifactDir) {
  await page.goto(fixture + '?files');
  const editor = page.locator('.ProseMirror');
  const tint = (text, color = 'rgba(0,0,0,0.1)') => `<mark data-color="${color}">${text}</mark>`;
  const mist = text => tint(text, 'rgba(255,255,255,0.1)');
  const ink = text => `<span style="color:#182130">${text}</span>`;
  await editor.evaluate(({editor}, source) => editor.commands.setContent(source), [
    `<p>${tint('Tint')} <a href="/help">${tint('Clear', 'transparent')}</a> ${tint('Deep', '#000000cc')}</p>`,
    '<p><span style="color:#ffffff80">Soft white</span></p>',
    `<p><span style="color:#10204f">${tint('Blue')}</span> <span style="color:#fff">${tint('White')}</span></p>`,
    `<p><span style="color:rgba(16,28,79,0.15)">${tint('Pale', '#ffffdd')}</span></p>`,
    `<blockquote><p>${mist('Quote')} ${ink('Author')}</p></blockquote>`,
    `<table><tr><th>${mist('Header')} ${ink('Title')}</th></tr><tr><td>${mist('Cell')} ${ink('Row')}</td></tr></table>`,
    `<callout data-background-color="#182130"><p>${mist('Night')} ${tint('Day', 'rgba(255,255,255,0.8)')}</p>` +
    `<p>${ink('Same color')} <span style="color:#fff">Already legible</span></p></callout>`,
    `<callout data-background-color="#eeeeee"><p>${tint('Cloud')}</p></callout>`,
    '<p>End</p>',
  ].join(''));
  const original = await editor.evaluate(({editor}) => editor.getJSON());
  for (const theme of ['dark', 'light']) {
    if (theme === 'light') await page.getByTitle('Switch to light theme').click();
    await waitForStyles(editor);
    const file = await downloadDocument(page);
    await standalone(page, file, async (viewer, root) => {
      const dark = 'rgb(17, 17, 17)';
      const light = 'rgb(255, 255, 255)';
      const surface = theme === 'dark' ? light : dark;
      assert.equal(await root.getByText('Soft white').evaluate(node => getComputedStyle(node).backgroundColor), 'rgb(39, 52, 69)');
      const clear = 'rgba(0, 0, 0, 0)';
      const panel = theme === 'dark' ? light : clear;
      for (const [text, background] of [['Same color', light], ['Author', panel], ['Title', light], ['Row', panel]]) {
        assert.deepEqual(await root.getByText(text, {exact: true}).evaluate(el => {
          const {color, backgroundColor} = getComputedStyle(el);
          return [color, backgroundColor];
        }), ['rgb(24, 33, 48)', background], theme + ' ' + text);
      }
      assert.equal(await root.getByText('Already legible').evaluate(node => getComputedStyle(node).backgroundColor), clear);
      assert.equal(await root.locator('a').evaluate(node => getComputedStyle(node).textDecorationLine), 'underline');
      const colors = await root.locator('mark').evaluateAll(nodes =>
        Object.fromEntries(nodes.map(node => [node.textContent, getComputedStyle(node).color])));
      assert.deepEqual(colors, {
        Tint: dark, Clear: dark, Deep: light, Blue: 'rgb(16, 32, 79)', White: light, Pale: dark,
        Quote: surface, Header: light, Cell: surface, Night: light, Day: dark, Cloud: dark,
      });
      if (artifactDir) await root.screenshot({path: artifactDir + '/html-tints-' + theme + '.png'});
    });
    await openFile(page, file);
    await editor.getByText('End', {exact: true}).waitFor();
    assert.deepEqual(await editor.evaluate(({editor}) => editor.getJSON()), original);
  }
}

export async function htmlHostStyles(page, fixture) {
  await page.goto(fixture + '?files&host=ok');
  const editor = page.locator('.ProseMirror');
  await editor.evaluate(el => {
    const root = el.closest('.tiptap-editor-root');
    root.style.setProperty('--tiptap-editor-font-scale', '0.875');
    root.style.setProperty('--tiptap-heading-border-primary', '#123456');
    root.style.setProperty('--tiptap-toolbar-bg', '#fedcba');
    root.style.setProperty('--app-only', 'unrelated');
    el.editor.commands.setContent('<h1>Snapshot</h1><p>Plain text</p>');
  });
  await page.getByRole('button', {name: 'Save', exact: true}).click();
  await page.waitForFunction(() => document.querySelector('[data-testid=document-host-save]').textContent);
  const {data} = JSON.parse(await page.getByTestId('document-host-save').textContent());
  assert.doesNotMatch(data.html, /unrelated|--tiptap-toolbar-bg/);
  assert.equal(await page.getByTestId('markdown-html').textContent(), '<h1>Snapshot</h1><p>Plain text</p>');
  await standalone(page, {buffer: Buffer.from(data.html)}, async (_, root) => {
    const heading = el => {
      const {fontSize, borderBottomColor} = getComputedStyle(el);
      return {fontSize, borderBottomColor};
    };
    assert.deepEqual(await root.locator('h1').evaluate(heading), await editor.locator('h1').evaluate(heading));
  });
}

export async function htmlHostReopen(page, fixture) {
  await page.goto(fixture + '?files&host=ok');
  const editor = page.locator('.ProseMirror');
  await editor.evaluate(({editor}) => editor.commands.setContent(
    '<p>  keep   spaces  </p><pre><code class="language-json">{\n  "key": 1\n}</code></pre><p>End</p>',
    {parseOptions: {preserveWhitespace: 'full'}},
  ));
  await editor.locator('pre .hljs-attr').waitFor();
  await page.getByRole('button', {name: 'Save', exact: true}).click();
  await page.waitForFunction(() => document.querySelector('[data-testid=document-host-save]').textContent);
  const {data} = JSON.parse(await page.getByTestId('document-host-save').textContent());
  const store = html => page.evaluate(html =>
    localStorage.setItem('markdown-smoke-document', JSON.stringify({html})), html);
  await store(data.html);
  await page.getByText('New blank document').click();
  const check = async () => {
    await editor.getByText('End', {exact: true}).waitFor();
    assert.deepEqual(await editor.evaluate(({editor}) => editor.getJSON()), data.json);
    assert.equal(await page.locator('.tiptap-editor-document-dirty').count(), 0);
    assert.ok(await editor.evaluate(({editor}) => !editor.can().undo()));
  };
  await page.getByText('Reopen HTML').click();
  await check();
  await page.goto(fixture + '?files&saved-html');
  await check();
  await store('<p>  regular   HTML  </p>');
  await page.getByText('Reopen HTML').click();
  await editor.getByText('regular HTML').waitFor();
  assert.equal(await editor.locator('p').textContent(), 'regular HTML');
}

export async function htmlCode(page, fixture, artifactDir) {
  await page.goto(fixture + '?files');
  const editor = page.locator('.ProseMirror');
  await editor.evaluate(el => {
    el.closest('.tiptap-editor-root').style.setProperty('--tiptap-syntax-keyword', '#a86ac1');
    el.editor.commands.setContent([
      '<pre><code class="language-ts">const x: string = "&lt;b&gt;&amp;&lt;/b&gt;";\n  console.log(x);\n</code></pre>',
      '<pre><code class="language-html">&lt;span&gt;hello&lt;/span&gt;</code></pre>',
      '<pre><code class="language-plaintext">  exact   spacing </code></pre>',
      '<p>End</p>',
    ].join(''), {parseOptions: {preserveWhitespace: 'full'}});
  });
  await editor.locator('pre .hljs-keyword').first().waitFor();
  const original = await editor.evaluate(({editor}) => editor.getJSON());
  const tokens = root => root.locator('pre code span[class*="hljs-"]').evaluateAll(spans =>
    spans.map(span => [span.textContent, getComputedStyle(span).color]));
  for (const theme of ['dark', 'light']) {
    if (theme === 'light') await page.getByTitle('Switch to light theme').click();
    const file = await downloadDocument(page);
    await standalone(page, file, async (viewer, root) => {
      assert.deepEqual(await tokens(root), await tokens(editor));
      assert.equal(await root.locator('pre b, pre button, pre [data-node-view-content]').count(), 0);
      assert.equal(await root.locator('code.language-ts').textContent(), original.content[0].content[0].text);
      assert.equal(await root.locator('code.language-plaintext').textContent(), '  exact   spacing ');
      if (artifactDir) await viewer.screenshot({path: artifactDir + '/html-code-' + theme + '.png'});
    });
    await openFile(page, file);
    await editor.getByText('End', {exact: true}).waitFor();
    assert.deepEqual(await editor.evaluate(({editor}) => editor.getJSON()), original);
  }
}

export async function htmlMermaid(page, fixture, artifactDir) {
  await page.goto(fixture + '?files');
  const editor = page.locator('.ProseMirror');
  const diagram = 'flowchart LR\n  A[초안] --> B[검토]\n';
  const invalid = 'invalid diagram';
  await editor.evaluate((el, sources) => {
    el.editor.commands.setContent({
      type: 'doc',
      content: [...sources.map(text => ({
        type: 'codeBlock', attrs: {language: 'mermaid'}, content: [{type: 'text', text}],
      })), {type: 'paragraph', content: [{type: 'text', text: 'After diagram'}]}],
    });
  }, [diagram, invalid]);
  await editor.locator('.tiptap-mermaid-preview svg').getByText('검토').waitFor();
  await editor.locator('.tiptap-mermaid-error').waitFor();
  const original = await editor.evaluate(({editor}) => editor.getJSON());
  const file = await downloadDocument(page);
  await standalone(page, file, async (viewer, root) => {
    assert.equal(await root.locator('svg, iframe, object, embed').count(), 0);
    const preview = root.locator('img');
    assert.equal(await preview.count(), 1);
    assert.ok(await preview.evaluate(async image => {
      await image.decode();
      return image.currentSrc.startsWith('data:image/svg+xml') && image.naturalWidth && image.clientHeight;
    }));
    const blocks = root.locator('code.language-mermaid');
    assert.equal(await blocks.first().textContent(), diagram);
    assert.equal(await blocks.first().isVisible(), false);
    assert.equal(await blocks.last().textContent(), invalid);
    assert.ok(await blocks.last().isVisible());
    await viewer.setViewportSize({width: 320, height: 640});
    assert.equal(await viewer.evaluate(() => document.documentElement.scrollWidth), 320);
    if (artifactDir) await viewer.screenshot({path: artifactDir + '/html-mermaid.png'});
  });
  await openFile(page, file);
  await editor.locator('.tiptap-mermaid-preview svg').getByText('검토').waitFor();
  assert.deepEqual(await editor.evaluate(({editor}) => editor.getJSON()), original);

  // Save in the same task as a text edit, before the replacement diagram can render.
  const fresh = await editor.evaluate(async ({editor}) => {
    const {serializeDocumentFile} = await import('/src/components/TiptapEditor/documentFiles.ts');
    editor.commands.insertContentAt(1, 'new ');
    return serializeDocumentFile(editor, 'html', 'fresh.html');
  });
  await standalone(page, {buffer: Buffer.from(fresh)}, async (_, root) => {
    assert.equal(await root.locator('img').count(), 0);
    assert.equal(await root.locator('code').first().textContent(), 'new ' + diagram);
  });
}
