import {useEffect, useRef, useState} from 'react';
import type {Editor} from '@tiptap/core';

import {insertDocumentBlocks} from '../documentBlocks';
import {getDocumentFileFormat, MAX_DOCUMENT_DROP_SIZE, readDocumentFile} from '../documentFiles';
import type {TiptapEditorProps} from '../types';

export function useDocumentDrop(editor: Editor | null, editable: boolean, documentKey: TiptapEditorProps['documentKey']) {
  const request = useRef(0);
  const [error, setError] = useState<'dropFailed' | 'dropChanged' | 'oversized'>();

  useEffect(() => {
    setError(undefined);
    return () => { request.current += 1; };
  }, [documentKey, editable, editor]);

  function drop(files: FileList, point: {left: number; top: number}) {
    const documents = Array.from(files).filter((file) => getDocumentFileFormat(file.name));
    if (!documents.length) return false;
    if (!editable || !editor?.isEditable || editor.isDestroyed) return true;

    const id = ++request.current;
    setError(undefined);
    if (documents.reduce((bytes, file) => bytes + file.size, 0) > MAX_DOCUMENT_DROP_SIZE) {
      setError('oversized');
      return true;
    }

    const {doc, selection} = editor.state;
    const position = editor.view.posAtCoords(point)?.pos ?? selection.to;
    void (async () => {
      try {
        const loaded = await Promise.all(documents.map((file) => readDocumentFile(editor, file)));
        if (id !== request.current || editor.isDestroyed || !editor.isEditable) return;
        if (editor.state.doc !== doc) {
          setError('dropChanged');
          return;
        }
        if (!insertDocumentBlocks(editor, loaded.flatMap(({content}) => content.content ?? []), position)) {
          setError('dropFailed');
          return;
        }
        editor.commands.focus();
      } catch {
        if (id === request.current) setError('dropFailed');
      }
    })();
    return true;
  }

  return {drop, error};
}
