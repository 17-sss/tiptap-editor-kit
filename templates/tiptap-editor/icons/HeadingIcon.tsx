import type {SVGProps} from 'react';

import {IconBase} from './IconBase';

export const HeadingIcon = (props: SVGProps<SVGSVGElement>) => (
  <IconBase {...props}>
    <path d="M6 12h12" />
    <path d="M6 20V4" />
    <path d="M18 20V4" />
  </IconBase>
);
