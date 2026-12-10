import type {SVGProps} from 'react';

import {IconBase} from './IconBase';

export const CopyCodeIcon = (props: SVGProps<SVGSVGElement>) => (
  <IconBase strokeWidth="1.75" {...props}>
    <path d="M4 16H3V3h13v1" />
    <rect x="7" y="7" width="14" height="14" rx="2" />
    <path d="m12.5 11.5-2.5 2.5 2.5 2.5m3-5L18 14l-2.5 2.5" />
  </IconBase>
);
