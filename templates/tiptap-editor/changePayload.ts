import {getHTMLFromFragment, type Editor, type JSONContent} from '@tiptap/core';

import type {TiptapEditorChangePayload} from './types';

export function createChangePayload(editor: Editor): TiptapEditorChangePayload {
  // The editor remains live, but a delayed read must use this update's document.
  const {doc, schema} = editor.state;
  let html: string | undefined;
  let json: JSONContent | undefined;
  return {
    editor,
    get html() {
      return html ??= getHTMLFromFragment(doc.content, schema);
    },
    get json() {
      return json ??= doc.toJSON();
    },
  };
}
