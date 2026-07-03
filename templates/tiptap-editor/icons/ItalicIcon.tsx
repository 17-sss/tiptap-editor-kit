import type {SVGProps} from 'react';

import {IconBase} from './IconBase';

export const ItalicIcon = (props: SVGProps<SVGSVGElement>) => (
  <IconBase {...props}>
    <line x1="19" x2="10" y1="4" y2="4" />
    <line x1="14" x2="5" y1="20" y2="20" />
    <line x1="15" x2="9" y1="4" y2="20" />
  </IconBase>
);
