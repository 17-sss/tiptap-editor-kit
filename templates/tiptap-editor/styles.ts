import {cx} from './utils';

interface TiptapEditorContentRecipeOptions {
  disableDefaultMargin?: boolean;
  experimentalStyle?: boolean;
  density?: boolean;
}

export function tiptapEditorContentRecipe(options: TiptapEditorContentRecipeOptions = {}) {
  return cx(
    'tiptap-editor-content',
    options.disableDefaultMargin ? 'tiptap-editor-content--disable-default-margin' : '',
    options.experimentalStyle ? 'tiptap-editor-content--experimental-style' : '',
    options.density ? 'tiptap-editor-content--density' : '',
  );
}
