import {useEffect, useId, useState} from 'react';

import {useTiptapTranslation} from '../labels';

interface MermaidPreviewProps {
  code: string;
}

let mermaidInitialized = false;

async function renderMermaid(id: string, code: string) {
  const mermaid = (await import('mermaid')).default;

  if (!mermaidInitialized) {
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: 'default',
    });

    mermaidInitialized = true;
  }

  // Mermaid needs layout for text measurements and may leave an error SVG when it throws.
  const container = document.createElement('div');
  container.style.cssText = 'position:fixed;inset:0;overflow:hidden;visibility:hidden;pointer-events:none';
  document.body.append(container);
  try {
    return await mermaid.render(id, code, container);
  } finally {
    container.remove();
  }
}

export function MermaidPreview({code}: MermaidPreviewProps) {
  const {t} = useTiptapTranslation();
  const reactId = useId();
  const [svg, setSvg] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function render() {
      const trimmedCode = code.trim();

      if (!trimmedCode) {
        setSvg('');
        setError(null);
        return;
      }

      try {
        const safeId = reactId.replace(/[^a-zA-Z0-9_-]/g, '');
        const renderId = `tiptap-mermaid-${safeId}-${Date.now()}`;

        const result = await renderMermaid(renderId, trimmedCode);

        if (!cancelled) {
          setSvg(result.svg);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setSvg('');
          setError(err instanceof Error ? err.message : String(err));
        }
      }
    }

    void render();

    return () => {
      cancelled = true;
    };
  }, [code, reactId]);

  if (error) {
    return (
      <div className="tiptap-mermaid-error">
        <strong>{t('mermaid.errorTitle')}</strong>
        <pre>{error}</pre>
      </div>
    );
  }

  if (!svg) {
    return <div className="tiptap-mermaid-empty">{t('mermaid.emptyPreview')}</div>;
  }

  return <div className="tiptap-mermaid-preview" dangerouslySetInnerHTML={{__html: svg}} />;
}
