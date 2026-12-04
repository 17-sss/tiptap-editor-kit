import {useEffect, useRef, useState, type ChangeEvent} from 'react';

import type {Editor} from '@tiptap/core';

import {insertMarkdownBlocks, parseMarkdownDocument} from '../markdown';
import type {TiptapEditorProps} from '../types';

export const MAX_MARKDOWN_FILE_SIZE_MB = 2;
type ImportError = 'invalidFile' | 'oversized' | 'invalidContent' | 'documentChanged';

export function useMarkdownFileImport(editor: Editor | null, editable: boolean, documentKey: TiptapEditorProps['documentKey']) {
  const inputRef = useRef<HTMLInputElement>(null);
  const request = useRef(0);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<ImportError>();

  useEffect(() => {
    setReading(false);
    setError(undefined);
    return () => { request.current += 1; };
  }, [editor, editable, documentKey]);

  async function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file || !editable || !editor?.markdown || editor.isDestroyed || !editor.isEditable) return;

    const id = ++request.current;
    setError(undefined);
    if (!/\.(?:md|markdown)$/i.test(file.name) || !file.size) {
      setError('invalidFile');
      return;
    }
    if (file.size > MAX_MARKDOWN_FILE_SIZE_MB * 1024 * 1024) {
      setError('oversized');
      return;
    }

    const {doc, selection} = editor.state;
    setReading(true);
    try {
      const text = new TextDecoder('utf-8', {fatal: true}).decode(await file.arrayBuffer());
      if (id !== request.current || editor.isDestroyed || !editor.isEditable) return;
      if (editor.state.doc !== doc || !editor.state.selection.eq(selection)) {
        setError('documentChanged');
        return;
      }

      if (!insertMarkdownBlocks(editor, parseMarkdownDocument(editor, text).content)) {
        setError('invalidContent');
        return;
      }
      editor.commands.focus();
    } catch {
      if (id === request.current) setError('invalidContent');
    } finally {
      if (id === request.current) setReading(false);
    }
  }

  return {inputRef, reading, error, onFileChange};
}
