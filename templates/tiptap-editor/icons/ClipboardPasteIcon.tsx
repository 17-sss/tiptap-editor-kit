import type {SVGProps} from 'react';

import {IconBase} from './IconBase';

export const ClipboardPasteIcon = (props: SVGProps<SVGSVGElement>) => (
  <IconBase {...props}>
    <rect width="8" height="4" x="8" y="2" rx="1" />
    <path d="M16 4h2a2 2 0 0 1 2 2v3M8 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3" />
    <path d="M12 12h4l4 4v6h-8zM16 12v4h4" />
  </IconBase>
);
