import {useEffect, useState, type FormEvent} from 'react';

import type {Editor} from '@tiptap/core';
import {NodeSelection} from '@tiptap/pm/state';

import {SigmaIcon} from '../icons';
import {useTiptapTranslation} from '../labels';
import type {TiptapEditorProps} from '../types';
import {EditorDialog} from './EditorDialog';
import {ToolbarButton} from './ToolbarButton';

type MathNodeType = 'inlineMath' | 'blockMath';
type MathTarget = {doc: Editor['state']['doc']; from: number; to: number; editing: boolean};

interface MathToolbarButtonProps {
  editor: Editor | null;
  disabled: boolean;
  documentKey: TiptapEditorProps['documentKey'];
  portalContainer: HTMLElement | null;
}

export function MathToolbarButton({editor, disabled, documentKey, portalContainer}: MathToolbarButtonProps) {
  const {t} = useTiptapTranslation();
  const [target, setTarget] = useState<MathTarget>();
  const [latex, setLatex] = useState('');
  const [type, setType] = useState<MathNodeType>('inlineMath');

  useEffect(() => { setTarget(undefined); }, [editor, documentKey, disabled]);

  function open() {
    if (!editor || disabled || !editor.isEditable) return;
    const {doc, selection} = editor.state;
    if (selection.$from.parent.type.spec.code) return;

    const node = selection instanceof NodeSelection ? selection.node : null;
    const name = node?.type.name;
    const editing = name === 'inlineMath' || name === 'blockMath';
    setLatex(editing ? String(node?.attrs.latex ?? '') : '');
    setType(name === 'blockMath' ? 'blockMath' : 'inlineMath');
    setTarget({doc, from: selection.from, to: selection.to, editing});
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || !target || disabled || !editor.isEditable || editor.state.doc !== target.doc || !latex.trim()) return;
    if (editor.commands.insertContentAt({from: target.from, to: target.to}, {type, attrs: {latex: latex.trim()}})) {
      setTarget(undefined);
    }
  }

  return (
    <>
      <ToolbarButton
        label={t('math.label')}
        icon={<SigmaIcon aria-hidden="true" />}
        disabled={disabled || !editor?.schema.nodes.inlineMath || !editor?.schema.nodes.blockMath}
        onClick={open}
      />
      <EditorDialog
        title={t(target?.editing ? 'math.edit' : 'math.insert')}
        open={Boolean(target)}
        onClose={() => setTarget(undefined)}
        restoreFocus={() => editor?.commands.focus()}
        portalContainer={portalContainer}
      >
        <form className="tiptap-editor-dialog-form" onSubmit={submit}>
          <textarea aria-label={t('math.latex')} value={latex} onChange={(event) => setLatex(event.target.value)} rows={3} />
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
          <div className="tiptap-editor-dialog-actions">
            <button type="button" onClick={() => setTarget(undefined)}>{t('dialog.cancel')}</button>
            <button type="submit" disabled={!latex.trim()}>{t('dialog.apply')}</button>
          </div>
        </form>
      </EditorDialog>
    </>
  );
}
