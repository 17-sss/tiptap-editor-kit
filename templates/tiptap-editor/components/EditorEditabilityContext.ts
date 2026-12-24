import {createContext} from 'react';
import type {TiptapCodeBlockOptions, TiptapEditorTheme} from '../types';

export const EditorEditabilityContext = createContext<{
  editable: boolean;
  viewOnly: boolean;
  theme: TiptapEditorTheme;
  codeBlockOptions?: TiptapCodeBlockOptions;
} | undefined>(undefined);
