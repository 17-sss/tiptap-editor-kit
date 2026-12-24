import {useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Node} from '@tiptap/core';
import {Image} from '@tiptap/extension-image';
import {useEditor} from '@tiptap/react';
import {DOMSerializer} from '@tiptap/pm/model';
import StarterKit from '@tiptap/starter-kit';
import {
  TiptapEditor,
  type TiptapCodeBlockOptions,
  type TiptapEditorChangePayload,
  type TiptapEditorProps,
  type TiptapEditorTheme,
} from './components/TiptapEditor';
import './components/TiptapEditor/TiptapEditor.css';

const query = new URLSearchParams(location.search);

const mermaidContent = [
  '<pre><code class="language-mermaid">flowchart LR\n  A[Start] --&gt; B[Finish]</code></pre>',
  '<pre><code class="language-mermaid">flowchart LR\n  A["$$x^2 + 1$$"] --&gt; B[Result]</code></pre>',
].join('');

const foreignDetailsNode = Node.create({
  name: 'details',
  group: 'block',
  content: 'block+',
  parseHTML: () => [{tag: 'details'}],
  renderHTML: () => ['details', 0],
});

function ExternalEditor({onChange}: Pick<TiptapEditorProps, 'onChange'>) {
  const [updateCount, setUpdateCount] = useState(0);
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      query.has('levels') ? StarterKit.configure({heading: {levels: [2, 4]}}) : StarterKit,
      ...(query.has('foreign-details') ? [foreignDetailsNode] : []),
    ],
    content: '<p>External</p>',
    injectCSS: false,
    onUpdate: ({transaction}) => {
      if (transaction.docChanged) setUpdateCount((count) => count + 1);
    },
  });

  return (
    <>
      {editor && <TiptapEditor editor={editor} onChange={onChange} />}
      <output data-testid="external-update-count">{updateCount}</output>
    </>
  );
}

function uploadDocument(textAlign?: string | null) {
  return {
    type: 'doc',
    content: ['여기', '나중 선택'].map((text) => ({
      type: 'paragraph',
      ...(textAlign === undefined ? {} : {attrs: {textAlign}}),
      content: [{type: 'text', text}],
    })),
  };
}

const unknownDocument = {type: 'doc', content: [{type: 'unknownBlock'}]};

function ReadOnlyUploadFixture() {
  const [viewOnly, setViewOnly] = useState(false);
  const [editable, setEditable] = useState(true);
  const [documentKey, setDocumentKey] = useState(0);
  const [events, setEvents] = useState<string[]>([]);
  const [finish, setFinish] = useState<(() => void) | null>(null);
  const [state, setState] = useState({pending: 0, failed: 0});
  const states = useRef<Record<number, typeof state>>({});
  const [saves, setSaves] = useState<string[]>([]);
  const [mounted, setMounted] = useState(true);
  const echoMarkdown = query.has('echo-markdown');
  const echo = query.get('echo');
  const [content, setContent] = useState<TiptapEditorProps['content']>(() => {
    if (query.has('invalid-json')) return unknownDocument;
    if (query.has('json-seed')) return uploadDocument();
    return echoMarkdown ? '여기\n\n나중 선택' : '<p>여기</p><p>나중 선택</p>';
  });
  const onChange = (change: TiptapEditorChangePayload) => {
    if (echoMarkdown) setContent(change.editor.getMarkdown());
    if (echo === 'html' || echo === 'json') setContent(change[echo]);
    if (echo === 'json-reordered') setContent({content: change.json.content, type: 'doc'});
    if (echo === 'json-defaults') {
      setContent({...change.json, content: change.json.content?.map((node) =>
        node.type === 'paragraph' && node.attrs?.textAlign === null ? {type: node.type, content: node.content} : node)});
    }
  };
  const attempts = useRef(new Set<string>());
  const pixel = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  const onImageUpload: NonNullable<TiptapEditorProps['onImageUpload']> = (file, report, signal) =>
    new Promise((resolve, reject) => {
      setEvents((previous) => [...previous, `start:${file.name}`]);
      if (file.name === 'permanent.png') {
        reject(Object.assign(new Error('Rejected'), {retryable: false}));
        return;
      }
      if (file.name.startsWith('retry') && !attempts.current.has(file.name)) {
        attempts.current.add(file.name);
        reject(new Error('Temporary'));
        return;
      }
      if (!['A.png', 'late.png', 'transfer.png', 'processing.png'].includes(file.name)) {
        resolve(pixel);
        return;
      }
      if (file.name === 'transfer.png') report?.({progress: 37});
      if (file.name === 'processing.png') report?.({progress: 100});
      signal?.addEventListener('abort', () => {
        setEvents((previous) => [...previous, `abort:${file.name}`]);
      }, {once: true});
      // This uploader deliberately returns a result even after receiving an abort signal.
      setFinish(() => () => {
        setEvents((previous) => [...previous, `finish:${file.name}`]);
        resolve(pixel);
      });
    });

  return (
    <>
      <button onClick={() => setViewOnly((current) => !current)}>Toggle view-only</button>
      <button onClick={() => setEditable((current) => !current)}>Toggle lock</button>
      <button onClick={() => setDocumentKey((current) => current + 1)}>Switch document</button>
      <input aria-label="Outside" />
      <button onClick={() => setContent('<p>Reset</p>')}>Replace content</button>
      {query.has('json-seed') && <>
        <button onClick={() => setContent(uploadDocument(null))}>Refresh content</button>
        <button onClick={() => setContent({type: 'doc', content: []})}>Empty document</button>
        <button onClick={() => setContent(uploadDocument('right'))}>Align content</button>
        <button onClick={() => setContent(unknownDocument)}>Unknown node</button>
        <button onClick={() => setContent({type: 'doc', content: [{type: 'paragraph', content: uploadDocument().content}]})}>Nested paragraphs</button>
      </>}
      <button onClick={() => setMounted(false)}>Unmount</button>
      <button data-testid="finish" disabled={!finish} onClick={() => finish?.()}>Finish upload</button>
      {mounted && <TiptapEditor
        contentType={echoMarkdown ? 'markdown' : 'html'}
        onChange={echoMarkdown || echo ? onChange : undefined}
        documentToolbar={query.has('toolbar')}
        saveShortcut={!query.has('app-shortcut')}
        onImageUploadStateChange={next => {
          states.current[documentKey] = next;
          setState(next);
        }}
        onSave={() => setSaves((previous) => [...previous, 'save'])}
        onSaveAs={() => setSaves((previous) => [...previous, 'save-as'])}
        style={{height: 530}}
        content={content}
        imageUploadLimit={Number(query.get('limit')) || undefined}
        documentKey={documentKey}
        viewOnly={viewOnly}
        editable={editable}
        onImageUpload={query.has('base64') ? undefined : onImageUpload}
      />}
      <output data-testid="states-by-key">{JSON.stringify(states.current)}</output>
      <output data-testid="upload-state">{JSON.stringify(state)}</output>
      <output data-testid="saves">{JSON.stringify(saves)}</output>
      <output data-testid="upload-events">{JSON.stringify(events)}</output>
    </>
  );
}

function SwappingEditors() {
  const [second, setSecond] = useState(false);
  const firstEditor = useEditor({extensions: [StarterKit, Image], content: '<p>First</p>'});
  const secondEditor = useEditor({extensions: [StarterKit, Image], content: '<p>Second</p>'});
  const editor = second ? secondEditor : firstEditor;
  return <>
    <button onClick={() => setSecond(true)}>Switch editor</button>
    {editor && <TiptapEditor editor={editor} documentKey={Number(second)} onImageUpload={() => '/pixel.png'} />}
  </>;
}

function EditorChangeFixture() {
  const [content, setContent] = useState<TiptapEditorProps['content']>('<p>Seed</p>');
  const [documentKey, setDocumentKey] = useState(0);
  const [events, setEvents] = useState<TiptapEditorChangePayload['html'][]>([]);

  const onChange: NonNullable<TiptapEditorProps['onChange']> = ({html, json}) => {
    setEvents((previous) => [...previous, html]);
    if (query.has('echo')) setContent(json);
  };

  return (
    <>
      <button onClick={() => setContent('<p>Reset</p>')}>Replace content</button>
      <button onClick={() => setDocumentKey((current) => current + 1)}>Switch document</button>
      {query.has('external') ? (
        <ExternalEditor onChange={onChange} />
      ) : (
        <TiptapEditor content={content} documentKey={documentKey} onChange={onChange} />
      )}
      <output data-testid="change-events">{JSON.stringify(events)}</output>
    </>
  );
}

const snapshots: TiptapEditorChangePayload[] = [];
if (query.has('snapshots')) Object.assign(window, {snapshots, DOMSerializer});

function SnapshotFixture() {
  const record = (payload: TiptapEditorChangePayload) => snapshots.push(payload);
  return (
    <>
      <TiptapEditor content="<p>첫째</p>" onChange={record} />
      <TiptapEditor content="<p>둘째</p>" onChange={record} />
    </>
  );
}

const customMermaidOptions: TiptapCodeBlockOptions = {
  mermaid: {
    themes: {
      light: {
        theme: 'base',
        fontFamily: 'Inter, system-ui, sans-serif',
        themeVariables: {
          background: '#f8fafc',
          primaryColor: '#e8f0fe',
          primaryBorderColor: '#1a73e8',
          primaryTextColor: '#1e293b',
          lineColor: '#3498db',
          secondaryColor: '#f1f5f9',
          tertiaryColor: '#ffffff',
        },
        flowchart: {
          curve: 'basis',
          nodeSpacing: 44,
          rankSpacing: 52,
        },
        sequence: {
          mirrorActors: false,
        },
        gantt: {
          barHeight: 22,
        },
      },
      dark: {
        theme: 'base',
        fontFamily: 'Inter, system-ui, sans-serif',
        themeVariables: {
          darkMode: true,
          background: '#1e242c',
          primaryColor: '#243447',
          primaryBorderColor: '#64b5f6',
          primaryTextColor: '#e2e8f0',
          lineColor: '#60a5fa',
          secondaryColor: '#28313b',
          tertiaryColor: '#1a1f26',
        },
        flowchart: {
          curve: 'basis',
          nodeSpacing: 44,
          rankSpacing: 52,
        },
      },
    },
  },
};

function MermaidThemesFixture() {
  const [theme, setTheme] = useState<TiptapEditorTheme>('light');
  const [showHidden, setShowHidden] = useState(false);
  const [customContent, setCustomContent] = useState(
    '<pre><code class="language-mermaid">flowchart LR\n  A[Draft] --&gt; B[Verified]</code></pre>' +
    '<pre><code class="language-mermaid">sequenceDiagram\n  Author-&gt;&gt;Editor: Save</code></pre>',
  );

  return (
    <div style={{display: 'grid', gap: 16, padding: 16}}>
      <div style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
        <button type="button" onClick={() => setTheme((current) => (current === 'light' ? 'dark' : 'light'))}>
          Toggle shared theme
        </button>
        <button type="button" onClick={() => setShowHidden((current) => !current)}>
          Toggle hidden diagram
        </button>
        <button
          type="button"
          onClick={() => setCustomContent('<pre><code class="language-mermaid">flowchart LR\n  A --&gt;</code></pre>')}
        >
          Break syntax
        </button>
        <button
          type="button"
          onClick={() =>
            setCustomContent(
              '<pre><code class="language-mermaid">flowchart LR\n  A[Recovered] --&gt; B[Clean]</code></pre>',
            )
          }
        >
          Recover syntax
        </button>
      </div>
      <div data-testid="custom-mermaid-editor">
        <TiptapEditor
          documentToolbar
          locale="en"
          theme={theme}
          onThemeChange={setTheme}
          content={customContent}
          codeBlockOptions={customMermaidOptions}
        />
      </div>
      <div data-testid="default-mermaid-editor">
        <TiptapEditor
          locale="en"
          theme={theme}
          onThemeChange={setTheme}
          content={'<pre><code class="language-mermaid">flowchart LR\n  X[DefaultStart] --&gt; Y[DefaultEnd]</code></pre>'}
        />
      </div>
      <div data-testid="hidden-mermaid-panel" style={{display: showHidden ? 'block' : 'none'}}>
        <TiptapEditor
          locale="en"
          theme={theme}
          onThemeChange={setTheme}
          content={'<pre><code class="language-mermaid">flowchart LR\n  H1[HiddenReady] --&gt; H2[VisibleNow]</code></pre>'}
          codeBlockOptions={customMermaidOptions}
        />
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  query.has('swap') ? <SwappingEditors /> :
  query.has('mermaid-themes') ? <MermaidThemesFixture /> :
  query.has('mermaid') ? <TiptapEditor content={mermaidContent} theme="dark" /> :
    query.has('snapshots') ? <SnapshotFixture /> :
    query.has('uploads') ? <ReadOnlyUploadFixture /> : <EditorChangeFixture />,
);
