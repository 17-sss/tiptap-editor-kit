import type {SVGProps} from 'react';

import {IconBase} from './IconBase';

export const CodeBlockIcon = (props: SVGProps<SVGSVGElement>) => (
  <IconBase {...props}>
    <polyline points="16 18 22 12 16 6" />
    <polyline points="8 6 2 12 8 18" />
  </IconBase>
);
