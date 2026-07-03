import {CSSProperties, FormEvent, MouseEvent, PointerEvent, ReactNode} from 'react';

import {HighlighterIcon, ClearIcon} from '../icons';

import {cx, makeRecipe} from '../utils';

interface ColorToolbarButtonProps {
  label: string;
  icon: ReactNode;
  active: boolean;
  color: string;
  fallbackColor: string;
  disabled: boolean;
  applyDensity?: boolean;
  colorInputLabel?: string;
  unsetLabel: string;
  unsetVisible?: boolean;
  onRememberSelection: () => void;
  onColorInput: (color: string) => void;
  onUnset: () => void;
}

export function ColorToolbarButton({
  label,
  icon,
  active,
  color,
  fallbackColor,
  disabled,
  applyDensity,
  colorInputLabel,
  unsetLabel,
  unsetVisible = active,
  onRememberSelection,
  onColorInput,
  onUnset,
}: ColorToolbarButtonProps) {
  const inputColorValue = getColorInputValue(color, fallbackColor);

  const handleColorPointerDown = (event: PointerEvent<HTMLInputElement>) => {
    event.stopPropagation();
    onRememberSelection();
  };

  const handleColorInput = (event: FormEvent<HTMLInputElement>) => {
    onColorInput(event.currentTarget.value);
  };

  const handleUnsetMouseDown = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    onRememberSelection();
  };

  const handleUnsetClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    onUnset();
  };

  return (
    <div
      className={colorToolbarButtonRecipe({density: applyDensity})}
      data-active={active ? 'true' : undefined}
      data-disabled={disabled ? 'true' : 'false'}
      title={label}
    >
      <span className={colorToolbarButtonIconCn} aria-hidden="true">
        {icon}
      </span>
      <input
        type="color"
        className={colorToolbarInputCn}
        value={inputColorValue}
        disabled={disabled}
        aria-label={colorInputLabel ?? label}
        title={colorInputLabel ?? label}
        onPointerDown={handleColorPointerDown}
        onInput={handleColorInput}
      />
      {unsetVisible ? (
        <button
          type="button"
          className={colorToolbarUnsetButtonRecipe({density: applyDensity})}
          disabled={disabled}
          aria-label={unsetLabel}
          title={unsetLabel}
          onMouseDown={handleUnsetMouseDown}
          onClick={handleUnsetClick}
        >
          <ClearIcon aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

interface ColorIndicatorIconProps {
  color: string;
  applyDensity?: boolean;
  children: ReactNode;
}

export function ColorIndicatorIcon({color, applyDensity, children}: ColorIndicatorIconProps) {
  return (
    <span
      className={colorIndicatorIconRecipe({density: applyDensity})}
      style={{'--tiptap-current-color': color || 'currentColor'} as CSSProperties}
      aria-hidden="true"
    >
      {children}
    </span>
  );
}

interface TextColorIconProps {
  color: string;
  applyDensity?: boolean;
}

export function TextColorIcon({color, applyDensity}: TextColorIconProps) {
  return (
    <ColorIndicatorIcon color={color} applyDensity={applyDensity}>
      <span className={textColorLetterCn(applyDensity)}>A</span>
    </ColorIndicatorIcon>
  );
}

interface HighlightColorIconProps {
  color: string;
  applyDensity?: boolean;
}

export function HighlightColorIcon({color, applyDensity}: HighlightColorIconProps) {
  return (
    <ColorIndicatorIcon color={color} applyDensity={applyDensity}>
      <HighlighterIcon aria-hidden="true" />
    </ColorIndicatorIcon>
  );
}

function getColorInputValue(color: string, fallbackColor: string) {
  return /^#[0-9a-f]{6}$/i.test(color) ? color : fallbackColor;
}

const colorToolbarButtonRecipe = makeRecipe('tiptap-editor-color-toolbar-button');

const colorToolbarButtonIconCn = 'tiptap-editor-color-toolbar-button-icon';

const colorToolbarInputCn = 'tiptap-editor-color-toolbar-input';

const colorToolbarUnsetButtonRecipe = makeRecipe('tiptap-editor-color-toolbar-unset-button');

const colorIndicatorIconRecipe = makeRecipe('tiptap-editor-color-indicator-icon');

const textColorLetterCn = (applyDensity?: boolean) => cx('tiptap-editor-text-color-letter', applyDensity ? 'tiptap-editor-text-color-letter--density' : '');
