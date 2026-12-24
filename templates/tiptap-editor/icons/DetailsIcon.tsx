import type {SVGProps} from 'react';

import {IconBase} from './IconBase';

export const DetailsIcon = (props: SVGProps<SVGSVGElement>) => (
  <IconBase {...props}>
    <path d="m4 7 4 4-4 4" />
    <path d="M12 7h8" />
    <path d="M12 12h8" />
    <path d="M12 17h6" />
  </IconBase>
);
