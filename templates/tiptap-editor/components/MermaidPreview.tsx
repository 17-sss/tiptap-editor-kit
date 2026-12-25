import {useEffect, useId, useMemo, useRef, useState} from 'react';

import {useTiptapTranslation} from '../labels';
import type {TiptapMermaidThemeConfig} from '../types';

interface MermaidPreviewProps {
  code: string;
  theme?: TiptapMermaidThemeConfig;
}

function pickMermaidThemeConfig(theme?: TiptapMermaidThemeConfig): TiptapMermaidThemeConfig | undefined {
  if (!theme) return undefined;
  const picked: TiptapMermaidThemeConfig = {};
  if (theme.theme !== undefined) picked.theme = theme.theme;
  if (theme.themeVariables !== undefined) picked.themeVariables = theme.themeVariables;
  if (theme.fontFamily !== undefined) picked.fontFamily = theme.fontFamily;
  if (theme.flowchart !== undefined) picked.flowchart = theme.flowchart;
  if (theme.sequence !== undefined) picked.sequence = theme.sequence;
  if (theme.gantt !== undefined) picked.gantt = theme.gantt;
  return picked;
}

function resolvePreviewBackground(theme?: TiptapMermaidThemeConfig) {
  const customBackground = theme?.themeVariables?.background;
  if (typeof customBackground === 'string' && customBackground.trim()) {
    return customBackground.trim();
  }
  if (theme?.theme === 'dark') {
    return 'var(--tiptap-content-bg, #1a1a1a)';
  }
  return undefined;
}

// Mermaid configuration is global. Serialize reset + initialize + render so editors with
// different theme settings on the same page do not leak configuration into each other.
let pendingRender = Promise.resolve();

async function renderMermaid(
  id: string,
  code: string,
  theme: TiptapMermaidThemeConfig | undefined,
  host: HTMLElement,
) {
  const mermaid = (await import('mermaid')).default;
  mermaid.mermaidAPI?.globalReset?.();
  mermaid.initialize({
    theme: 'default',
    ...pickMermaidThemeConfig(theme),
    startOnLoad: false,
    securityLevel: 'strict',
  });

  // Mermaid needs layout for text measurements and may leave an error SVG when it throws.
  const container = document.createElement('div');
  container.style.cssText =
    'position:fixed;inset:0;overflow:hidden;visibility:hidden;pointer-events:none';
  // Measure with the same label typography that the finished SVG inherits.
  container.className = 'tiptap-mermaid-preview';
  host.append(container);
  try {
    return await mermaid.render(id, code, container);
  } finally {
    container.remove();
  }
}

export function MermaidPreview({code, theme}: MermaidPreviewProps) {
  const {t} = useTiptapTranslation();
  const reactId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const [preview, setPreview] = useState<{
    source: string;
    themeKey: string;
    svg: string;
    background?: string;
  }>();
  const [error, setError] = useState<string | null>(null);

  const normalizedTheme = useMemo(() => pickMermaidThemeConfig(theme), [
    theme?.theme,
    theme?.fontFamily,
    theme?.themeVariables ? JSON.stringify(theme.themeVariables) : '',
    theme?.flowchart ? JSON.stringify(theme.flowchart) : '',
    theme?.sequence ? JSON.stringify(theme.sequence) : '',
    theme?.gantt ? JSON.stringify(theme.gantt) : '',
  ]);
  const themeKey = useMemo(() => JSON.stringify(normalizedTheme ?? null), [normalizedTheme]);
  const previewBackground = resolvePreviewBackground(normalizedTheme);

  useEffect(() => {
    let cancelled = false;
    let visibilityObserver: ResizeObserver | undefined;

    async function render() {
      const trimmedCode = code.trim();

      if (!trimmedCode) {
        setPreview(undefined);
        setError(null);
        return;
      }

      const host = containerRef.current?.parentElement;
      if (!host) return;

      if (!host.getClientRects().length) {
        visibilityObserver?.disconnect();
        visibilityObserver = new ResizeObserver(() => {
          if (cancelled || !host.getClientRects().length) return;
          visibilityObserver?.disconnect();
          visibilityObserver = undefined;
          void render();
        });
        visibilityObserver.observe(host);
        return;
      }

      try {
        const safeId = reactId.replace(/[^a-zA-Z0-9_-]/g, '');
        const renderId = `tiptap-mermaid-${safeId}-${Date.now()}`;

        const resultPromise = pendingRender.then(() => {
          if (cancelled || !host.isConnected) return undefined;
          if (!host.getClientRects().length) {
            visibilityObserver?.disconnect();
            visibilityObserver = new ResizeObserver(() => {
              if (cancelled || !host.getClientRects().length) return;
              visibilityObserver?.disconnect();
              visibilityObserver = undefined;
              void render();
            });
            visibilityObserver.observe(host);
            return undefined;
          }
          return renderMermaid(renderId, trimmedCode, normalizedTheme, host);
        });
        pendingRender = resultPromise.then(
          () => undefined,
          () => undefined,
        );
        const result = await resultPromise;

        if (!cancelled && result) {
          setPreview({
            source: trimmedCode,
            themeKey,
            svg: result.svg,
            background: previewBackground,
          });
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setPreview(undefined);
          setError(err instanceof Error ? err.message : String(err));
        }
      }
    }

    void render();

    return () => {
      cancelled = true;
      visibilityObserver?.disconnect();
    };
  }, [code, reactId, normalizedTheme, themeKey, previewBackground]);

  if (error) {
    return (
      <div ref={containerRef} className="tiptap-mermaid-error">
        <strong>{t('mermaid.errorTitle')}</strong>
        <pre>{error}</pre>
      </div>
    );
  }

  if (!preview) {
    return (
      <div ref={containerRef} className="tiptap-mermaid-empty">
        {t('mermaid.emptyPreview')}
      </div>
    );
  }

  // Only mark the preview as matching the current source once the SVG rendered
  // for the active theme finishes, so an HTML save during a theme switch falls
  // back to source instead of exporting a stale-theme SVG.
  const isCurrentTheme = preview.themeKey === themeKey;

  return (
    <div
      ref={containerRef}
      className="tiptap-mermaid-preview"
      data-mermaid-source={isCurrentTheme ? preview.source : undefined}
      style={preview.background ? {backgroundColor: preview.background} : undefined}
      dangerouslySetInnerHTML={{__html: preview.svg}}
    />
  );
}
