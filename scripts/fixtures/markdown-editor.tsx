import {startTransition, useState, type ComponentProps} from 'react';
import {createRoot} from 'react-dom/client';
import {useEditor} from '@tiptap/react';
import {StarterKit} from '@tiptap/starter-kit';

import {TiptapEditor, type TiptapDocumentSaveData, type TiptapEditorChangePayload, type TiptapEditorContentType, type TiptapEditorTheme, type TiptapThemeOptions} from './components/TiptapEditor';
import './components/TiptapEditor/TiptapEditor.css';

function storedDocument() {
  const saved = localStorage.getItem('markdown-smoke-document');
  return saved ? JSON.parse(saved) : undefined;
}

function MarkdownFixture() {
  const params = new URLSearchParams(window.location.search);
  const initialMarkdown = params.has('initial');
  const files = params.has('files');
  const [showFiles, setShowFiles] = useState(files);
  const host = params.get('host');
  const [source, setSource] = useState('');
  const [contentType, setContentType] = useState<TiptapEditorContentType>(initialMarkdown ? 'markdown' : 'html');
  const [content, setContent] = useState<ComponentProps<typeof TiptapEditor>['content']>(() => {
    if (params.has('saved-html')) return storedDocument()?.html;
    return initialMarkdown ? '# Initial Markdown' : '<p>Existing content</p>';
  });
  const [documentKey, setDocumentKey] = useState(0);
  const [viewOnly, setViewOnly] = useState(params.has('viewer'));
  const [change, setChange] = useState<TiptapEditorChangePayload>();
  const [hostResult, setHostResult] = useState<{action: 'save' | 'saveAs'; data: TiptapDocumentSaveData}>();
  const [reflections, setReflections] = useState(0);

  function load(nextContent: typeof content, type: TiptapEditorContentType = 'html') {
    setContent(nextContent);
    setContentType(type);
    setDocumentKey((current) => current + 1);
  }

  function save() {
    if (!change || change.editor.view.composing) return;
    change.editor.commands.closeHistoryGroup?.();
    localStorage.setItem('markdown-smoke-document', JSON.stringify({html: change.html, json: change.json}));
  }

  function reopen(format: 'html' | 'json') {
    const saved = storedDocument();
    if (saved) load(saved[format]);
  }

  async function saveToHost(action: 'save' | 'saveAs', data: TiptapDocumentSaveData) {
    setHostResult({action, data});
    if (host === 'reject') throw new Error('The smoke host rejected the save.');
    if (host === 'defer') {
      await new Promise<void>((resolve) => window.addEventListener('test-finish-save', () => resolve(), {once: true}));
    }
    if (!params.has('echo')) return;
    const reflect = () => reflectSave(data);
    if (params.has('reverse')) window.addEventListener('test-reflect-' + action, reflect, {once: true});
    else if (params.has('late')) window.addEventListener('test-reflect-save', reflect, {once: true});
    else if (params.has('transition')) startTransition(reflect);
    else reflect();
  }

  function reflectSave(data: TiptapDocumentSaveData) {
    setReflections((count) => count + 1);
    const echo = params.get('echo');
    if (echo === 'markdown' || echo === 'json' || echo === 'html') {
      setContent(data[echo] ?? '');
      setContentType(echo === 'markdown' ? 'markdown' : 'html');
    }
    if (echo === 'json-reordered') setContent({content: data.json.content, type: 'doc'});
    if (echo === 'json-defaults') setContent(JSON.parse(JSON.stringify(data.json, (key, value) =>
      key === 'textAlign' && value === null ? undefined : value)));
  }

  return (
    <main style={{padding: 16, background: '#101217'}}>
      <textarea aria-label="Markdown source" value={source} onChange={(event) => setSource(event.target.value)} />
      <div>
        <button onClick={() => load(source, 'markdown')}>Load Markdown string</button>
        <button onClick={() => load('')}>New blank document</button>
        {files && <button onClick={() => setViewOnly((value) => !value)}>Toggle view only</button>}
        {files && <button onClick={() => setShowFiles((value) => !value)}>Toggle file controls</button>}
        <button onClick={save} disabled={!change}>Save HTML and JSON</button>
        <button onClick={() => reopen('html')}>Reopen HTML</button>
        <button onClick={() => reopen('json')}>Reopen JSON</button>
        {params.has('restore') && hostResult && (
          <button onClick={() => load(hostResult.data.json)}>Restore saved version</button>
        )}
      </div>
      <TiptapEditor
        content={content}
        contentType={contentType}
        documentKey={documentKey}
        viewOnly={viewOnly}
        documentToolbar={showFiles || Boolean(host)}
        documentName={host ? 'Hosted document' : undefined}
        onSave={host ? (data) => saveToHost('save', data) : undefined}
        onSaveAs={host ? (data) => saveToHost('saveAs', data) : undefined}
        defaultTheme="dark"
        locale="en"
        onChange={setChange}
      />
      <output data-testid="markdown-html" hidden>{change?.html}</output>
      <output data-testid="markdown-json" hidden>{change && JSON.stringify(change.json)}</output>
      <output data-testid="document-host-save" data-reflections={reflections} hidden>{hostResult && JSON.stringify(hostResult)}</output>
    </main>
  );
}

function ExternalDocumentFixture() {
  const host = new URLSearchParams(window.location.search).has('host');
  const editor = useEditor({immediatelyRender: false, extensions: [StarterKit], content: '<p>External document</p>', injectCSS: false});
  const [hostResult, setHostResult] = useState<{action: 'save' | 'saveAs'; data: TiptapDocumentSaveData}>();

  return (
    <main>
      {editor ? (
        <TiptapEditor
          editor={editor}
          locale="en"
          documentToolbar
          onSave={host ? (data) => setHostResult({action: 'save', data}) : undefined}
          onSaveAs={host ? (data) => setHostResult({action: 'saveAs', data}) : undefined}
        />
      ) : null}
      <output data-testid="document-host-save" hidden>{hostResult && JSON.stringify(hostResult)}</output>
    </main>
  );
}

const external = new URLSearchParams(window.location.search).has('external');
function ThemeFixture() {
  const named = new URLSearchParams(window.location.search).has('named');
  const [mode, setMode] = useState('system');
  const [value, setValue] = useState<TiptapEditorTheme>('dark');
  const [hidden, setHidden] = useState(false);
  const [viewOnly, setViewOnly] = useState(false);
  const options: TiptapThemeOptions = {
    value: mode === 'fixed' ? 'light' : mode === 'controlled' ? value : mode === 'manual' ? undefined : mode,
    themes: named ? {ocean: {base: 'dark', tokens: {'--tiptap-content-bg': '#103344', '--tiptap-syntax-bg': '#234567'}}} : undefined,
    systemThemes: named ? {dark: 'ocean'} : undefined,
    onChange: mode === 'controlled' ? setValue : undefined,
    showToggle: !hidden,
    tokens: {
      light: {'--tiptap-content-bg': '#faeeee', '--tiptap-code-control-bg': '#203040',
        '--tiptap-code-control-text': '#ffffff', '--tiptap-code-control-muted-text': '#aabbcc',
        '--tiptap-pre-bg': '#345678', '--tiptap-pre-code-text': '#abcdef', '--tiptap-syntax-keyword': '#fedcba'},
      dark: {'--tiptap-content-bg': '#123456'},
    },
  };
  return <>
    {['system', 'fixed', 'controlled', 'manual', ...(named ? ['ocean', 'missing'] : [])].map(m => <button key={m} onClick={() => setMode(m)}>{m}</button>)}
    <button onClick={() => setValue('dark')}>Host dark</button>
    <button onClick={() => setHidden(!hidden)}>Hide toggle</button>
    <button onClick={() => setViewOnly(!viewOnly)}>Viewer</button>
    <TiptapEditor themeOptions={options} viewOnly={viewOnly} content={'<pre><code class="language-javascript">const value = 1;</code></pre>'} />
    {named && <TiptapEditor themeOptions={{
      value: 'ocean', themes: {ocean: {base: 'light', tokens: {'--tiptap-content-bg': '#ffeecc'}}},
    }} />}
  </>;
}
const testTheme = new URLSearchParams(window.location.search).has('theme-options');
function CodeOptionsFixture() {
  const [viewOnly, setViewOnly] = useState(false);
  const [hide, setHide] = useState(true);
  return <>
    <button onClick={() => setViewOnly(!viewOnly)}>Viewer</button>
    <button onClick={() => setHide(!hide)}>Toggle copy</button>
    <TiptapEditor viewOnly={viewOnly} codeBlockOptions={{
      typescript: {showCopyButton: !hide},
      mermaid: {showCopyButton: !hide, preview: true},
    }} contentType="markdown" content={'~~~ts\nconst n = 1;\n~~~\n\n~~~java\nclass A {}\n~~~\n\n~~~mermaid\ngraph LR; A-->B\n~~~'} />
  </>;
}
const testCodeOptions = new URLSearchParams(window.location.search).has('code-options');
createRoot(document.getElementById('root')!).render(testCodeOptions ? <CodeOptionsFixture /> : testTheme ? <ThemeFixture /> : external ? <ExternalDocumentFixture /> : <MarkdownFixture />);
