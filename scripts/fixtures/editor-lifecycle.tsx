import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {useEditor} from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {
  TiptapEditor,
  type TiptapEditorChangePayload,
  type TiptapEditorProps,
} from './components/TiptapEditor';
import './components/TiptapEditor/TiptapEditor.css';

const query = new URLSearchParams(location.search);

const mermaidContent = [
  '<pre><code class="language-mermaid">flowchart LR\n  A[Start] --&gt; B[Finish]</code></pre>',
  '<pre><code class="language-mermaid">flowchart LR\n  A["$$x^2 + 1$$"] --&gt; B[Result]</code></pre>',
].join('');

function ExternalEditor({onChange}: Pick<TiptapEditorProps, 'onChange'>) {
  const [updateCount, setUpdateCount] = useState(0);
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [StarterKit],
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

function ReadOnlyUploadFixture() {
  const [viewOnly, setViewOnly] = useState(false);
  const [documentKey, setDocumentKey] = useState(0);
  const [events, setEvents] = useState<string[]>([]);
  const [finish, setFinish] = useState<(() => void) | null>(null);
  const [html, setHtml] = useState('<p>Seed</p>');
  const onImageUpload: NonNullable<TiptapEditorProps['onImageUpload']> = (file, _report, signal) =>
    new Promise((resolve) => {
      setEvents((previous) => [...previous, `start:${file.name}`]);
      if (file.name === 'new-document.png') {
        resolve('data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7');
        return;
      }
      signal?.addEventListener('abort', () => {
        setEvents((previous) => [...previous, `abort:${file.name}`]);
      }, {once: true});
      // This uploader deliberately returns a result even after receiving an abort signal.
      setFinish(() => () => {
        setEvents((previous) => [...previous, `finish:${file.name}`]);
        resolve('data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7');
      });
    });

  return (
    <>
      <button onClick={() => setViewOnly((current) => !current)}>Toggle view-only</button>
      <button onClick={() => setDocumentKey((current) => current + 1)}>Switch document</button>
      <button disabled={!finish} onClick={() => finish?.()}>Finish upload</button>
      <TiptapEditor
        content="<p>Seed</p>"
        documentKey={documentKey}
        viewOnly={viewOnly}
        onImageUpload={onImageUpload}
        onChange={(change) => setHtml(change.html)}
      />
      <output data-testid="upload-events">{JSON.stringify(events)}</output>
      <output data-testid="html-output">{html}</output>
    </>
  );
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

createRoot(document.getElementById('root')!).render(
  query.has('mermaid') ? <TiptapEditor content={mermaidContent} theme="dark" /> :
    query.has('uploads') ? <ReadOnlyUploadFixture /> : <EditorChangeFixture />,
);
