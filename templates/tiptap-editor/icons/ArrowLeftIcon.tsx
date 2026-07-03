import type {SVGProps} from 'react';

import {IconBase} from './IconBase';

export const ArrowLeftIcon = (props: SVGProps<SVGSVGElement>) => (
  <IconBase {...props}>
    <path d="m12 19-7-7 7-7" />
    <path d="M19 12H5" />
  </IconBase>
);
