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

function EditorChangeFixture() {
  const [content, setContent] = useState<TiptapEditorProps['content']>('<p>Seed</p>');
  const [events, setEvents] = useState<TiptapEditorChangePayload['html'][]>([]);

  const onChange: NonNullable<TiptapEditorProps['onChange']> = ({html, json}) => {
    setEvents((previous) => [...previous, html]);
    if (query.has('echo')) setContent(json);
  };

  return (
    <>
      <button onClick={() => setContent('<p>Reset</p>')}>Replace content</button>
      {query.has('external') ? (
        <ExternalEditor onChange={onChange} />
      ) : (
        <TiptapEditor content={content} onChange={onChange} />
      )}
      <output data-testid="change-events">{JSON.stringify(events)}</output>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<EditorChangeFixture />);
