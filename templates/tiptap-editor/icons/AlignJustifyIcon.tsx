import type {SVGProps} from 'react';

import {IconBase} from './IconBase';

export const AlignJustifyIcon = (props: SVGProps<SVGSVGElement>) => (
  <IconBase {...props}>
    <path d="M3 12h18" />
    <path d="M3 18h18" />
    <path d="M3 6h18" />
  </IconBase>
);
