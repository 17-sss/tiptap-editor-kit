import {useCallback, useEffect, useId, useMemo, useState, type FormEvent} from 'react';

import type {Editor} from '@tiptap/core';
import {NodeSelection} from '@tiptap/pm/state';
import katex from 'katex';

import {SigmaIcon} from '../icons';
import {useTiptapTranslation} from '../labels';
import type {TiptapEditorProps} from '../types';
import {EditorDialog} from './EditorDialog';
import {ToolbarDropdown} from './ToolbarDropdown';

type MathNodeType = 'inlineMath' | 'blockMath';
type MathTarget = {doc: Editor['state']['doc']; from: number; to: number; editing: boolean};

function isMathNode(type?: string): type is MathNodeType {
  return type === 'inlineMath' || type === 'blockMath';
}

interface MathToolbarButtonProps {
  editor: Editor | null;
  disabled: boolean;
  documentKey: TiptapEditorProps['documentKey'];
  portalContainer: HTMLElement | null;
}

export function MathToolbarButton({editor, disabled, documentKey, portalContainer}: MathToolbarButtonProps) {
  const {t} = useTiptapTranslation();
  const latexId = useId();
  const [target, setTarget] = useState<MathTarget>();
  const [latex, setLatex] = useState('');
  const [type, setType] = useState<MathNodeType>('blockMath');

  useEffect(() => { setTarget(undefined); }, [editor, documentKey, disabled]);

  const open = useCallback(() => {
    if (!editor || disabled || !editor.isEditable) return;
    const {doc, selection} = editor.state;
    if (selection.$from.parent.type.spec.code) return;

    const node = selection instanceof NodeSelection ? selection.node : null;
    const name = node?.type.name;
    const editing = isMathNode(name);
    setLatex(editing ? String(node?.attrs.latex ?? '') : '');
    setType(editing ? name : 'blockMath');
    setTarget({doc, from: selection.from, to: selection.to, editing});
  }, [disabled, editor]);

  useEffect(() => {
    if (!editor || disabled) return;
    const {view} = editor;
    const clickFormula = (event: MouseEvent) => {
      if (!editor.isEditable || !(event.target instanceof Element)) return;
      const formula = event.target.closest('.tiptap-mathematics-render');
      if (!formula || !view.dom.contains(formula)) return;
      const pos = view.posAtDOM(formula, 0, -1);
      if (pos < 0 || !isMathNode(view.state.doc.nodeAt(pos)?.type.name)) return;
      event.preventDefault();
      event.stopPropagation();
      editor.commands.setNodeSelection(pos);
      open();
    };
    const editSelectedFormula = (event: KeyboardEvent) => {
      const {selection} = view.state;
      if (!editor.isEditable || event.isComposing || event.key !== 'Enter' || event.altKey || event.shiftKey || event.ctrlKey || event.metaKey) return;
      if (!(selection instanceof NodeSelection) || !isMathNode(selection.node.type.name)) return;
      event.preventDefault();
      event.stopPropagation();
      open();
    };
    view.dom.addEventListener('click', clickFormula);
    view.dom.addEventListener('keydown', editSelectedFormula, true);
    return () => {
      view.dom.removeEventListener('click', clickFormula);
      view.dom.removeEventListener('keydown', editSelectedFormula, true);
    };
  }, [disabled, editor, open]);

  const filled = Boolean(target && latex.trim());
  const preview = useMemo(() => {
    if (!filled) return '';
    try {
      return katex.renderToString(latex.trim(), {displayMode: type === 'blockMath', trust: false, maxSize: 30});
    } catch {
      return '';
    }
  }, [filled, latex, type]);
  const invalid = filled && !preview;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || !target || disabled || !editor.isEditable || editor.state.doc !== target.doc || !preview) return;
    if (editor.commands.insertContentAt({from: target.from, to: target.to}, {type, attrs: {latex: latex.trim()}})) {
      setTarget(undefined);
    }
  }

  return (
    <>
      <ToolbarDropdown
        label={t('math.insertMenu')}
        icon={<SigmaIcon aria-hidden="true" />}
        disabled={disabled || !editor?.schema.nodes.inlineMath || !editor?.schema.nodes.blockMath}
        portalContainer={portalContainer}
        items={[{key: 'formula', label: t('math.insert'), onSelect: open}]}
      />
      <EditorDialog
        title={t(target?.editing ? 'math.edit' : 'math.insert')}
        open={Boolean(target)}
        onClose={() => setTarget(undefined)}
        restoreFocus={() => editor?.commands.focus()}
        portalContainer={portalContainer}
      >
        <form className="tiptap-editor-dialog-form" onSubmit={submit}>
          <label className="tiptap-editor-math-field" htmlFor={latexId}>
            {t('math.latex')}
            <textarea
              id={latexId}
              value={latex}
              placeholder="\frac{a}{b}"
              onChange={(event) => setLatex(event.target.value)}
              aria-invalid={invalid || undefined}
              aria-describedby={invalid ? `${latexId}-error` : undefined}
              spellCheck={false}
              autoCapitalize="off"
              autoComplete="off"
              rows={3}
            />
          </label>
          {!target?.editing ? (
            <div className="tiptap-editor-dialog-modes" role="group" aria-label={t('math.mode')}>
              <button type="button" aria-pressed={type === 'inlineMath'} onClick={() => setType('inlineMath')}>
                {t('math.inline')}
              </button>
              <button type="button" aria-pressed={type === 'blockMath'} onClick={() => setType('blockMath')}>
                {t('math.block')}
              </button>
            </div>
          ) : null}
          <div className="tiptap-editor-math-preview" role="group" aria-label={t('math.preview')}>
            <div className="tiptap-editor-math-preview-label">{t('math.preview')}</div>
            {invalid ? (
              <p className="tiptap-editor-math-preview-error" id={`${latexId}-error`} role="status">{t('math.invalid')}</p>
            ) : (
              <div className="tiptap-editor-math-preview-body" dangerouslySetInnerHTML={{__html: preview}} />
            )}
          </div>
          <div className="tiptap-editor-dialog-actions">
            <button type="button" onClick={() => setTarget(undefined)}>{t('dialog.cancel')}</button>
            <button type="submit" disabled={!preview}>{t('dialog.apply')}</button>
          </div>
        </form>
      </EditorDialog>
    </>
  );
}
