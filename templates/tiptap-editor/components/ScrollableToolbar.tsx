import {useLayoutEffect, useRef, useState, type ReactNode} from 'react';

import {ChevronDownIcon} from '../icons';
import {useTiptapTranslation} from '../labels';
import {ToolbarButton} from './ToolbarButton';

export function ScrollableToolbar({children}: {children: ReactNode}) {
  const {t} = useTiptapTranslation();
  const container = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const tools = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<'fits' | 'start' | 'middle' | 'end'>('fits');

  useLayoutEffect(() => {
    const frame = container.current;
    const row = viewport.current;
    const items = tools.current;
    if (!frame || !row || !items) return;
    const measure = () => {
      // Compare against the full space, including any visible scroll buttons.
      if (items.offsetWidth <= frame.clientWidth) setPosition('fits');
      else if (row.scrollLeft <= 1) setPosition('start');
      else if (row.scrollLeft + row.clientWidth >= row.scrollWidth - 1) setPosition('end');
      else setPosition('middle');
    };
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(frame);
    observer?.observe(row);
    observer?.observe(items);
    if (!observer) window.addEventListener('resize', measure);
    row.addEventListener('scroll', measure);
    return () => {
      observer?.disconnect();
      if (!observer) window.removeEventListener('resize', measure);
      row.removeEventListener('scroll', measure);
    };
  }, []);

  const move = (direction: number) => {
    const row = viewport.current;
    if (row) row.scrollLeft += direction * row.clientWidth * 0.8;
  };
  return (
    <div className="tiptap-editor-toolbar-scroll" ref={container}>
      {position !== 'fits' && (
        <ToolbarButton
          label={t('toolbar.scrollLeft')}
          icon={<ChevronDownIcon aria-hidden="true" style={{transform: 'rotate(90deg)'}} />}
          disabled={position === 'start'}
          onClick={() => move(-1)}
        />
      )}
      <div className="tiptap-editor-toolbar" ref={viewport}>
        <div className="tiptap-editor-toolbar-items" ref={tools}>{children}</div>
      </div>
      {position !== 'fits' && (
        <ToolbarButton
          label={t('toolbar.scrollRight')}
          icon={<ChevronDownIcon aria-hidden="true" style={{transform: 'rotate(-90deg)'}} />}
          disabled={position === 'end'}
          onClick={() => move(1)}
        />
      )}
    </div>
  );
}
