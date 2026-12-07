import type {SVGProps} from 'react';
import {IconBase} from './IconBase';

export const DocumentOpenIcon = (props: SVGProps<SVGSVGElement>) => (
  <IconBase {...props}><path d="M3 19V5a2 2 0 0 1 2-2h4l3 3h7a2 2 0 0 1 2 2v2M3 19l3-8h16l-3 8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" /></IconBase>
);

export const DocumentSaveIcon = (props: SVGProps<SVGSVGElement>) => (
  <IconBase {...props}><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12l4 4v12a2 2 0 0 1-2 2ZM7 3v6h9V3M7 21v-8h10v8" /></IconBase>
);

export const DocumentSaveAsIcon = (props: SVGProps<SVGSVGElement>) => (
  <IconBase {...props}>
    <path d="M10 22H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8l4 4v4M14 2v4h4" />
    <path d="M21.5 12.5a1.4 1.4 0 0 1 0 2l-6 6-3.5 1 1-3.5 6-6a1.4 1.4 0 0 1 2 0z" />
  </IconBase>
);

export const EllipsisIcon = (props: SVGProps<SVGSVGElement>) => (
  <IconBase {...props}><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></IconBase>
);
