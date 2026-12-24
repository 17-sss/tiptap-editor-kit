import type {CSSProperties, FormEvent, MouseEvent, PointerEvent, ReactNode} from 'react';

import {HighlighterIcon, ClearIcon} from '../icons';

import {makeRecipe} from '../utils';

interface ColorToolbarButtonProps {
  label: string;
  icon: ReactNode;
  active: boolean;
  color: string;
  fallbackColor: string;
  disabled: boolean;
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
    <div className={colorToolbarButtonWrapCn}>
      <div
        className={colorToolbarButtonRecipe({})}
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
      </div>
      {unsetVisible ? (
        <button
          type="button"
          className={colorToolbarUnsetButtonRecipe({})}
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
  children: ReactNode;
}

export function ColorIndicatorIcon({color, children}: ColorIndicatorIconProps) {
  return (
    <span
      className={colorIndicatorIconRecipe({})}
      style={{'--tiptap-current-color': color || 'currentColor'} as CSSProperties}
      aria-hidden="true"
    >
      {children}
    </span>
  );
}

interface TextColorIconProps {
  color: string;
}

export function TextColorIcon({color}: TextColorIconProps) {
  return (
    <ColorIndicatorIcon color={color}>
      <span className={textColorLetterCn}>A</span>
    </ColorIndicatorIcon>
  );
}

interface HighlightColorIconProps {
  color: string;
}

export function HighlightColorIcon({color}: HighlightColorIconProps) {
  return (
    <ColorIndicatorIcon color={color}>
      <HighlighterIcon aria-hidden="true" />
    </ColorIndicatorIcon>
  );
}

function getColorInputValue(color: string, fallbackColor: string) {
  if (typeof color !== 'string') return fallbackColor;
  if (/^#[0-9a-f]{6}$/i.test(color)) return color;
  if (/^#[0-9a-f]{3}$/i.test(color)) return color.replace(/[0-9a-f]/gi, '$&$&');
  // Older HTML files stored the browser's normalized rgb() spelling.
  const rgb = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i.exec(color);
  const channels = rgb?.slice(1).map(Number);
  if (!channels || channels.some(value => value > 255)) return fallbackColor;
  return '#' + channels.map(value => value.toString(16).padStart(2, '0')).join('');
}

const colorToolbarButtonWrapCn = 'tiptap-editor-color-toolbar-button-wrap';

const colorToolbarButtonRecipe = makeRecipe('tiptap-editor-color-toolbar-button');

const colorToolbarButtonIconCn = 'tiptap-editor-color-toolbar-button-icon';

const colorToolbarInputCn = 'tiptap-editor-color-toolbar-input';

const colorToolbarUnsetButtonRecipe = makeRecipe('tiptap-editor-color-toolbar-unset-button');

const colorIndicatorIconRecipe = makeRecipe('tiptap-editor-color-indicator-icon');

const textColorLetterCn = 'tiptap-editor-text-color-letter';
