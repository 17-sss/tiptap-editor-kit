import {createContext} from 'react';

export const EditorEditabilityContext = createContext<{
  editable: boolean;
  viewOnly: boolean;
  hideMermaidHeader: boolean;
} | undefined>(undefined);
