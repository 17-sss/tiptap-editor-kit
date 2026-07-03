import type {SVGProps} from 'react';

import {IconBase} from './IconBase';

export const ListIcon = (props: SVGProps<SVGSVGElement>) => (
  <IconBase {...props}>
    <path d="M3 12h.01" />
    <path d="M3 18h.01" />
    <path d="M3 6h.01" />
    <path d="M8 12h13" />
    <path d="M8 18h13" />
    <path d="M8 6h13" />
  </IconBase>
);
