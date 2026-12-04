import type {SVGProps} from 'react';
import {IconBase} from './IconBase';

export const DocumentOpenIcon = (props: SVGProps<SVGSVGElement>) => (
  <IconBase {...props}><path d="M3 19V5a2 2 0 0 1 2-2h4l3 3h7a2 2 0 0 1 2 2v2M3 19l3-8h16l-3 8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" /></IconBase>
);

export const DocumentSaveIcon = (props: SVGProps<SVGSVGElement>) => (
  <IconBase {...props}><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12l4 4v12a2 2 0 0 1-2 2ZM7 3v6h9V3M7 21v-8h10v8" /></IconBase>
);
