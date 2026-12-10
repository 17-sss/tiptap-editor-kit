import {createContext} from 'react';
import type {TiptapMermaidViewOnlyMode} from '../types';

export const EditorEditabilityContext = createContext<{
  editable: boolean;
  viewOnly: boolean;
  mermaidViewOnlyMode: TiptapMermaidViewOnlyMode;
} | undefined>(undefined);
