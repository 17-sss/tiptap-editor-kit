import {ButtonHTMLAttributes, MouseEvent, ReactNode} from 'react';

import {cx, makeRecipe} from '../utils';


interface ToolbarButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: ReactNode;
  label: string;
  active?: boolean;
  applyDensity?: boolean;
}

export function ToolbarButton({
  icon,
  label,
  active,
  applyDensity,
  className,
  onMouseDown,
  ...props
}: ToolbarButtonProps) {
  const handleMouseDown = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    onMouseDown?.(event);
  };

  return (
    <button
      type="button"
      className={cx(
        toolbarButtonRecipe({active: Boolean(active), density: applyDensity}),
        className,
      )}
      aria-label={label}
      aria-pressed={active ?? undefined}
      data-active={active ? 'true' : undefined}
      title={label}
      onMouseDown={handleMouseDown}
      {...props}
    >
      {icon}
    </button>
  );
}

const toolbarButtonRecipe = makeRecipe('tiptap-editor-toolbar-button');
