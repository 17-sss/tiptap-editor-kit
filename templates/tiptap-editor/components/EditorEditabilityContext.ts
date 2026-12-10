import {createContext} from 'react';

export const EditorEditabilityContext = createContext<{
  editable: boolean;
  viewOnly: boolean;
} | undefined>(undefined);
