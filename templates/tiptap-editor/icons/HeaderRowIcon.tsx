import type {SVGProps} from 'react';

import {IconBase} from './IconBase';

export const HeaderRowIcon = (props: SVGProps<SVGSVGElement>) => (
  <IconBase {...props}>
    <rect width="18" height="18" x="3" y="3" rx="2" />
    <path d="M3 9h18" />
  </IconBase>
);
