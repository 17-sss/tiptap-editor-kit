import {getHTMLFromFragment, type Editor, type JSONContent} from '@tiptap/core';

import {documentForExport} from './extensions/EditorTrailingNode';
import type {TiptapEditorChangePayload} from './types';

export function createChangePayload(editor: Editor): TiptapEditorChangePayload {
  // The editor remains live, but a delayed read must use this update's document.
  const {doc, schema} = editor.state;
  let snapshot: typeof doc | undefined;
  const getDocument = () => snapshot ??= documentForExport(doc);
  let html: string | undefined;
  let json: JSONContent | undefined;
  return {
    editor,
    get html() {
      return html ??= getHTMLFromFragment(getDocument().content, schema);
    },
    get json() {
      return json ??= getDocument().toJSON();
    },
  };
}
