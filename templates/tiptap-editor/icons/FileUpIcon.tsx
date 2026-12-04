import type {SVGProps} from 'react';

import {IconBase} from './IconBase';

export const FileUpIcon = (props: SVGProps<SVGSVGElement>) => (
  <IconBase {...props}>
    <path d="M6 22h12a2 2 0 0 0 2-2V7l-5-5H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2Z" />
    <path d="M14 2v4a2 2 0 0 0 2 2h4M12 18v-6m-3 3 3-3 3 3" />
  </IconBase>
);
