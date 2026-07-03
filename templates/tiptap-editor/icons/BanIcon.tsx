import type {SVGProps} from 'react';

import {IconBase} from './IconBase';

export const BanIcon = (props: SVGProps<SVGSVGElement>) => (
  <IconBase {...props}>
    <line x1="3" x2="21" y1="12" y2="12" />
    <polyline points="8 8 12 4 16 8" />
    <polyline points="16 16 12 20 8 16" />
  </IconBase>
);
