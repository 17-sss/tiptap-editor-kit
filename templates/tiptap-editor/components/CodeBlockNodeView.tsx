import {useCallback, useContext, useEffect, useRef, useState} from 'react';
import type {MouseEvent} from 'react';

import {CheckIcon, ClearIcon, CopyCodeIcon, RadixChevronDownIcon as ChevronDownIcon} from '../icons';
import {NodeViewContent, NodeViewWrapper, type NodeViewProps} from '@tiptap/react';
import {DropdownMenu} from 'radix-ui';

import {useTiptapTranslation} from '../labels';
import {TIPTAP_CODE_BLOCK_LANGUAGE_OPTIONS} from '../constants';
import {copyTextToClipboard, toTiptapCodeBlockLanguage} from '../functions';
import type {TiptapCodeBlockLanguage} from '../types';
import {EditorEditabilityContext} from './EditorEditabilityContext';
import {MermaidPreview} from './MermaidPreview';
import {useRestoreFocusOnEscape} from './useRestoreFocusOnEscape';

type CopyState = 'idle' | 'success' | 'failure';
const mermaidViewModes = ['code', 'preview', 'split'] as const;

const COPY_RESET_DELAY_MS = 2000;

const codeBlockLanguageSelectOptions = TIPTAP_CODE_BLOCK_LANGUAGE_OPTIONS.map(({value}) => ({
  value,
}));

export function CodeBlockNodeView({editor, node, updateAttributes}: NodeViewProps) {
  const {t} = useTiptapTranslation();
  const interaction = useContext(EditorEditabilityContext);
  const editable = interaction?.editable ?? editor.isEditable;
  const viewOnly = interaction?.viewOnly ?? false;
  const [mermaidViewMode, setMermaidViewMode] = useState<typeof mermaidViewModes[number]>('preview');
  const [copyState, setCopyState] = useState<CopyState>('idle');
  const [portalContainer, setPortalContainer] = useState<HTMLElement | null>(null);
  const resetTimerRef = useRef<number | null>(null);
  const languageControlRef = useRef<HTMLDivElement | null>(null);

  const clearResetTimer = () => {
    if (resetTimerRef.current === null) return;
    window.clearTimeout(resetTimerRef.current);
    resetTimerRef.current = null;
  };

  const scheduleReset = () => {
    clearResetTimer();
    resetTimerRef.current = window.setTimeout(() => setCopyState('idle'), COPY_RESET_DELAY_MS);
  };

  const handleCopyMouseDown = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
  };

  const handleCopyClick = async (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();

    const copied = await copyTextToClipboard(node.textContent);
    setCopyState(copied ? 'success' : 'failure');
    scheduleReset();
  };

  const handleLanguageChange = (value: string) => {
    if (!editable || !editor.isEditable) return;
    const nextLanguage = fromCodeBlockLanguageSelectValue(value);
    updateAttributes({language: nextLanguage});
  };

  const resolvePortalContainerForElement = useCallback((element: HTMLDivElement | null) => {
    const rootElement = element?.closest<HTMLElement>('.tiptap-editor-root');
    const nextPortalContainer = rootElement ?? null;
    setPortalContainer((currentPortalContainer) =>
      currentPortalContainer === nextPortalContainer ? currentPortalContainer : nextPortalContainer,
    );
  }, []);

  const resolvePortalContainer = useCallback(() => {
    resolvePortalContainerForElement(languageControlRef.current);
  }, [resolvePortalContainerForElement]);

  const setLanguageControlElement = useCallback(
    (element: HTMLDivElement | null) => {
      languageControlRef.current = element;
      resolvePortalContainerForElement(element);
    },
    [resolvePortalContainerForElement],
  );

  useEffect(function resolvePortalContainerAfterMount() {
    resolvePortalContainer();
  }, [resolvePortalContainer]);

  useEffect(function clearTimerOnUnmount() {
    return clearResetTimer;
  }, []);

  const language = typeof node.attrs.language === 'string' ? node.attrs.language : '';
  const rawLanguage = language.trim().split(/\s/, 1)[0];
  const normalizedLanguage = rawLanguage.toLowerCase();
  const selectedLanguage = toTiptapCodeBlockLanguage(normalizedLanguage || 'plaintext');
  const selectedLanguageValue = selectedLanguage;
  const sourceLanguage = selectedLanguage || normalizedLanguage;
  const codeClassName = sourceLanguage ? `language-${sourceLanguage}` : undefined;
  const isMermaid = normalizedLanguage === 'mermaid';
  const options = interaction?.codeBlockOptions;
  const showCopy = options?.[selectedLanguage || 'plaintext']?.showCopyButton !== false;
  const copyLabel = t(isMermaid ? (viewOnly ? 'mermaid.copySource' : 'codeBlock.copyMermaid') : 'codeBlock.copy');
  const CopyStateIcon = copyState === 'idle' ? CopyCodeIcon : copyState === 'success' ? CheckIcon : ClearIcon;
  const copyButton = showCopy && (
    <button
      className={isMermaid ? 'tiptap-mermaid-copy-button' : 'tiptap-code-copy-button'}
      type="button"
      contentEditable={false}
      data-tiptap-code-control="true"
      data-copy-state={copyState}
      aria-label={copyLabel}
      title={copyLabel}
      onMouseDown={handleCopyMouseDown}
      onClick={handleCopyClick}
    >
      <CopyStateIcon aria-hidden="true" />
    </button>
  );
  const copyStatus = showCopy && (
    <span className="tiptap-code-copy-status" contentEditable={false} role="status">
      {copyState === 'idle' ? '' : t(copyState === 'success' ? 'codeBlock.copied' : 'codeBlock.failed')}
    </span>
  );

  if (isMermaid) {
    const headerless = viewOnly && options?.mermaid?.preview === true;
    const viewMode = viewOnly ? (headerless ? 'preview' : mermaidViewMode) : undefined;
    return (
      <NodeViewWrapper
        as="div"
        className="tiptap-mermaid-block"
        data-language="mermaid"
        data-hide-header={(headerless && showCopy) || undefined}
      >
        {headerless ? copyButton : (
          <div className="tiptap-mermaid-header" data-view-only={viewOnly || undefined} contentEditable={false}>
            {viewOnly ? (
              <select
                className="tiptap-mermaid-view-select"
                aria-label={t('mermaid.viewLabel')}
                data-tiptap-code-control="true"
                value={mermaidViewMode}
                onChange={(event) => setMermaidViewMode(mermaidViewModes[event.currentTarget.selectedIndex] ?? 'preview')}
              >
                {mermaidViewModes.map((mode) => <option key={mode} value={mode}>{t(`mermaid.view.${mode}`)}</option>)}
              </select>
            ) : (
              <div
                ref={setLanguageControlElement}
                className={mermaidLanguageSelectBoxCn}
                data-tiptap-code-control="true"
              >
                <CodeBlockLanguageDropdown
                  t={t}
                  value={selectedLanguageValue}
                  fallbackLabel={rawLanguage || sourceLanguage}
                  editable={editable}
                  portalContainer={portalContainer}
                  onOpen={resolvePortalContainer}
                  onValueChange={handleLanguageChange}
                />
              </div>
            )}

            {copyButton}
          </div>
        )}

        {copyStatus}
        <div className="tiptap-mermaid-panels" data-view-mode={viewMode}>
          <div className="tiptap-mermaid-preview-panel" contentEditable={false} hidden={viewMode === 'code'}>
            <MermaidPreview
              code={node.textContent}
              theme={options?.mermaid?.themes?.[interaction?.theme ?? 'light']}
            />
          </div>
          <pre className="tiptap-mermaid-source" hidden={viewMode === 'preview'}>
            <NodeViewContent<'code'> as="code" className={codeClassName} spellCheck={false} />
          </pre>
        </div>
      </NodeViewWrapper>
    );
  }

  return (
    <NodeViewWrapper
      as="pre"
      data-copy-enabled={showCopy}
      data-language={sourceLanguage || undefined}
      data-view-only={viewOnly || undefined}
    >
      {!viewOnly && (
        <div
          ref={setLanguageControlElement}
          className={codeBlockLanguageSelectBoxCn}
          contentEditable={false}
          data-tiptap-code-control="true"
        >
          <CodeBlockLanguageDropdown
            t={t}
            value={selectedLanguageValue}
            fallbackLabel={rawLanguage || sourceLanguage}
            editable={editable}
            portalContainer={portalContainer}
            onOpen={resolvePortalContainer}
            onValueChange={handleLanguageChange}
          />
        </div>
      )}

      {copyButton}
      {copyStatus}

      <NodeViewContent<'code'> as="code" className={codeClassName} spellCheck={false} />
    </NodeViewWrapper>
  );
}

interface CodeBlockLanguageDropdownProps {
  t: (key: string) => string;
  value: string;
  fallbackLabel?: string;
  editable: boolean;
  portalContainer: HTMLElement | null;
  onOpen: () => void;
  onValueChange: (value: string) => void;
}

function CodeBlockLanguageDropdown({
  t,
  value,
  fallbackLabel,
  editable,
  portalContainer,
  onOpen,
  onValueChange,
}: CodeBlockLanguageDropdownProps) {
  const focusHandlers = useRestoreFocusOnEscape();
  const selectedOption = getCodeBlockLanguageSelectOption(value);

  const handleTriggerMouseDown = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
  };

  const handleItemMouseDown = (event: MouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
  };

  const handleOpenChange = (open: boolean) => {
    if (open) onOpen();
  };

  return (
    <DropdownMenu.Root key={editable ? 'editable' : 'readonly'} onOpenChange={handleOpenChange}>
      <DropdownMenu.Trigger
        className={codeBlockLanguageTriggerCn}
        aria-label={t('blocks.codeLanguage')}
        disabled={!editable}
        data-tiptap-code-control="true"
        onMouseDown={handleTriggerMouseDown}
      >
        <span className={codeBlockLanguageTriggerLabelCn}>
          {selectedOption
            ? getCodeBlockLanguageLabel(t, selectedOption.value)
            : fallbackLabel || t('codeLanguages.plaintext')}
        </span>
        <ChevronDownIcon aria-hidden="true" />
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal container={portalContainer ?? undefined}>
        <DropdownMenu.Content
          className={codeBlockLanguageContentCn}
          data-tiptap-code-control="true"
          sideOffset={4}
          align="start"
          {...focusHandlers}
        >
          {codeBlockLanguageSelectOptions.map((option) => {
            const isSelected = option.value === value;

            return (
              <DropdownMenu.Item
                key={option.value}
                className={codeBlockLanguageItemCn}
                data-selected={isSelected ? 'true' : undefined}
                data-tiptap-code-control="true"
                onMouseDown={handleItemMouseDown}
                onSelect={() => onValueChange(option.value)}
              >
                <span>{getCodeBlockLanguageLabel(t, option.value)}</span>
                {isSelected ? (
                  <span className={codeBlockLanguageItemIndicatorCn}>
                    <CheckIcon aria-hidden="true" />
                  </span>
                ) : null}
              </DropdownMenu.Item>
            );
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function getCodeBlockLanguageSelectOption(value: string) {
  return codeBlockLanguageSelectOptions.find((option) => option.value === value);
}

function fromCodeBlockLanguageSelectValue(value: string): TiptapCodeBlockLanguage {
  return toTiptapCodeBlockLanguage(value);
}

function getCodeBlockLanguageLabel(t: (key: string) => string, value: string) {
  return t(`codeLanguages.${value || 'plaintext'}`);
}

const codeBlockLanguageSelectBoxCn = 'tiptap-editor-code-block-language-select-box';

const mermaidLanguageSelectBoxCn = 'tiptap-editor-mermaid-language-select-box';

const codeBlockLanguageTriggerCn = 'tiptap-editor-code-block-language-trigger';

const codeBlockLanguageTriggerLabelCn = 'tiptap-editor-code-block-language-trigger-label';

const codeBlockLanguageContentCn = 'tiptap-editor-code-block-language-content';

const codeBlockLanguageItemCn = 'tiptap-editor-code-block-language-item';

const codeBlockLanguageItemIndicatorCn = 'tiptap-editor-code-block-language-item-indicator';
