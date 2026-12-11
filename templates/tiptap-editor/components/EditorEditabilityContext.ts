import {createContext} from 'react';
import type {TiptapCodeBlockOptions} from '../types';

export const EditorEditabilityContext = createContext<{
  editable: boolean;
  viewOnly: boolean;
  codeBlockOptions?: TiptapCodeBlockOptions;
} | undefined>(undefined);
