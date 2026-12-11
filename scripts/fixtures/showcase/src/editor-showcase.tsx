import {useState} from 'react';
import {createRoot} from 'react-dom/client';

import {TiptapEditor, type TiptapEditorLocale} from './components/TiptapEditor';
import {fullSample, initialSample} from './showcase-content';
import './components/TiptapEditor/TiptapEditor.css';
import './showcase.css';

const modes = [
  {value: 'edit', label: 'Edit'},
  {value: 'readonly', label: 'Read only'},
  {value: 'view', label: 'View only'},
] as const;

type Mode = typeof modes[number]['value'];

const mermaidModes = [
  {value: 'interactive', label: 'Interactive'},
  {value: 'preview-with-copy', label: 'Preview + copy'},
  {value: 'preview-only', label: 'Preview only'},
] as const;

function EditorShowcase() {
  const [document, setDocument] = useState({content: initialSample, name: 'Welcome', key: 0});
  const [mode, setMode] = useState<Mode>('edit');
  const [locale, setLocale] = useState<TiptapEditorLocale>('en');
  const [mermaidMode, setMermaidMode] = useState<typeof mermaidModes[number]['value']>('interactive');

  function load(content: string, name: string) {
    setDocument((previous) => ({content, name, key: previous.key + 1}));
  }

  return (
    <main className="showcase">
      <header className="showcase-header">
        <h1>Tiptap Editor Demo</h1>
        <div className="showcase-controls">
          <div className="showcase-controls">
            <button className="showcase-primary" type="button" onClick={() => load(fullSample, 'Full sample')}>
              Load full sample
            </button>
            <button type="button" onClick={() => load('', '')}>New document</button>
          </div>
          <div className="showcase-modes" role="group" aria-label="Editor mode">
            {modes.map(({value, label}) => (
              <button key={value} type="button" aria-pressed={mode === value} onClick={() => setMode(value)}>
                {label}
              </button>
            ))}
          </div>
          <select aria-label="Editor language" value={locale} onChange={(event) => setLocale(event.target.value === 'ko' ? 'ko' : 'en')}>
            <option value="en">English</option>
            <option value="ko">한국어</option>
          </select>
          <label className="showcase-option">
            Mermaid display
            <select
              value={mermaidMode}
              disabled={mode !== 'view'}
              onChange={(event) => {
                const value = event.currentTarget.value;
                setMermaidMode(mermaidModes.find((option) => option.value === value)?.value ?? 'interactive');
              }}
            >
              {mermaidModes.map(({value, label}) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </div>
      </header>
      <TiptapEditor
        content={document.content}
        documentName={document.name || undefined}
        documentKey={document.key}
        documentToolbar
        defaultTheme="light"
        editable={mode === 'edit'}
        viewOnly={mode === 'view'}
        codeBlockOptions={{mermaid: {
          preview: mermaidMode !== 'interactive',
          showCopyButton: mode !== 'view' || mermaidMode !== 'preview-only',
        }}}
        locale={locale}
      />
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<EditorShowcase />);
