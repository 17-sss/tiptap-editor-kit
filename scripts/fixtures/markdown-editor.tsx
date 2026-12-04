import {useState, type ComponentProps} from 'react';
import {createRoot} from 'react-dom/client';

import {TiptapEditor, type TiptapEditorChangePayload, type TiptapEditorContentType} from './components/TiptapEditor';
import './components/TiptapEditor/TiptapEditor.css';

function MarkdownFixture() {
  const initialMarkdown = new URLSearchParams(window.location.search).has('initial');
  const [source, setSource] = useState('');
  const [contentType, setContentType] = useState<TiptapEditorContentType>(initialMarkdown ? 'markdown' : 'html');
  const [content, setContent] = useState<ComponentProps<typeof TiptapEditor>['content']>(
    initialMarkdown ? '# Initial Markdown' : '<p>Existing content</p>',
  );
  const [documentKey, setDocumentKey] = useState(0);
  const [change, setChange] = useState<TiptapEditorChangePayload>();

  function load(nextContent: typeof content, type: TiptapEditorContentType = 'html') {
    setContent(nextContent);
    setContentType(type);
    setDocumentKey((current) => current + 1);
  }

  function save() {
    if (change) localStorage.setItem('markdown-smoke-document', JSON.stringify({html: change.html, json: change.json}));
  }

  function reopen(format: 'html' | 'json') {
    const saved = localStorage.getItem('markdown-smoke-document');
    if (saved) load(JSON.parse(saved)[format]);
  }

  return (
    <main style={{padding: 16, background: '#101217'}}>
      <textarea aria-label="Markdown source" value={source} onChange={(event) => setSource(event.target.value)} />
      <div>
        <button onClick={() => load(source, 'markdown')}>Load Markdown string</button>
        <button onClick={() => load('')}>New blank document</button>
        <button onClick={save} disabled={!change}>Save HTML and JSON</button>
        <button onClick={() => reopen('html')}>Reopen HTML</button>
        <button onClick={() => reopen('json')}>Reopen JSON</button>
      </div>
      <TiptapEditor
        content={content}
        contentType={contentType}
        documentKey={documentKey}
        defaultTheme="dark"
        locale="en"
        onChange={setChange}
      />
      <output data-testid="markdown-html" hidden>{change?.html}</output>
      <output data-testid="markdown-json" hidden>{change && JSON.stringify(change.json)}</output>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<MarkdownFixture />);
