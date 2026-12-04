import {useRef} from 'react';
import type {
  CSSProperties,
  ChangeEvent,
  FormEvent,
  MouseEvent,
  PointerEvent,
  ReactNode,
} from 'react';

import {Popover} from 'radix-ui';
import {ClearIcon} from '../icons';

import {cx, makeRecipe} from '../utils';

import type {TiptapCalloutBorderWidth} from '../types';
import {useRestoreFocusOnEscape} from './useRestoreFocusOnEscape';

interface CalloutBorderWidthOption {
  label: string;
  value: TiptapCalloutBorderWidth;
}

interface CalloutToolbarButtonProps {
  label: string;
  borderColorInputLabel: string;
  borderColorCompactLabel: string;
  backgroundColorInputLabel: string;
  backgroundColorCompactLabel: string;
  borderWidthLabel: string;
  borderWidthCompactLabel: string;
  icon: ReactNode;
  active: boolean;
  borderColor: string;
  fallbackBorderColor: string;
  backgroundColor: string;
  fallbackBackgroundColor: string;
  borderWidth: TiptapCalloutBorderWidth | '';
  fallbackBorderWidth: TiptapCalloutBorderWidth;
  borderWidthOptions: CalloutBorderWidthOption[];
  disabled: boolean;
  portalContainer?: HTMLElement | null;
  unsetLabel: string;
  unsetVisible?: boolean;
  onRememberSelection: () => void;
  onBorderColorInput: (color: string) => void;
  onBackgroundColorInput: (color: string) => void;
  onBorderWidthSelect: (borderWidth: TiptapCalloutBorderWidth) => void;
  onUnset: () => void;
}

export function CalloutToolbarButton({
  label,
  borderColorInputLabel,
  borderColorCompactLabel,
  backgroundColorInputLabel,
  backgroundColorCompactLabel,
  borderWidthLabel,
  borderWidthCompactLabel,
  icon,
  active,
  borderColor,
  fallbackBorderColor,
  backgroundColor,
  fallbackBackgroundColor,
  borderWidth,
  fallbackBorderWidth,
  borderWidthOptions,
  disabled,
  portalContainer,
  unsetLabel,
  unsetVisible = active,
  onRememberSelection,
  onBorderColorInput,
  onBackgroundColorInput,
  onBorderWidthSelect,
  onUnset,
}: CalloutToolbarButtonProps) {
  const focusHandlers = useRestoreFocusOnEscape();
  const borderColorValue = getColorInputValue(borderColor, fallbackBorderColor);
  const backgroundColorValue = getColorInputValue(backgroundColor, fallbackBackgroundColor);
  const selectedBorderWidth = borderWidth || fallbackBorderWidth;
  const borderColorInputRef = useRef<HTMLInputElement>(null);
  const backgroundColorInputRef = useRef<HTMLInputElement>(null);
  const activeColorInputRef = useRef<HTMLInputElement | null>(null);
  const colorPickerInteractionRef = useRef(false);

  const markColorPickerInteraction = () => {
    colorPickerInteractionRef.current = true;
  };

  const releaseColorPickerInteraction = () => {
    window.setTimeout(() => {
      colorPickerInteractionRef.current = false;
    }, 0);
  };

  const handleOpenChange = (open: boolean) => {
    if (open) onRememberSelection();
  };

  const handleTriggerMouseDown = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
  };

  const handleColorPointerDown = (event: PointerEvent<HTMLInputElement>) => {
    event.stopPropagation();
    activeColorInputRef.current = event.currentTarget;
    markColorPickerInteraction();
    onRememberSelection();
  };

  const handleBorderColorInput = (event: FormEvent<HTMLInputElement>) => {
    activeColorInputRef.current = event.currentTarget;
    markColorPickerInteraction();
    onBorderColorInput(event.currentTarget.value);
  };

  const handleBackgroundColorInput = (event: FormEvent<HTMLInputElement>) => {
    activeColorInputRef.current = event.currentTarget;
    markColorPickerInteraction();
    onBackgroundColorInput(event.currentTarget.value);
  };

  const handleColorChange = () => {
    releaseColorPickerInteraction();
  };

  const handleControlPanelPointerDownCapture = (event: PointerEvent<HTMLDivElement>) => {
    const target = event.target;
    if (target === borderColorInputRef.current || target === backgroundColorInputRef.current)
      return;

    activeColorInputRef.current?.blur();
    borderColorInputRef.current?.blur();
    backgroundColorInputRef.current?.blur();
    activeColorInputRef.current = null;
    releaseColorPickerInteraction();
  };

  const handleBorderWidthChange = (event: ChangeEvent<HTMLSelectElement>) => {
    onBorderWidthSelect(event.currentTarget.value as TiptapCalloutBorderWidth);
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
    <Popover.Root onOpenChange={handleOpenChange}>
      <div className={calloutToolbarButtonWrapCn}>
        <Popover.Trigger asChild>
          <button
            type="button"
            className={calloutToolbarButtonRecipe({active})}
            disabled={disabled}
            aria-label={label}
            aria-pressed={active ?? undefined}
            data-active={active ? 'true' : undefined}
            title={label}
            onMouseDown={handleTriggerMouseDown}
          >
            {icon}
          </button>
        </Popover.Trigger>
        {unsetVisible ? (
          <button
            type="button"
            className={calloutUnsetButtonRecipe({})}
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
      <Popover.Portal container={portalContainer ?? undefined}>
        <Popover.Content
          className={calloutControlPanelCn}
          sideOffset={6}
          align="start"
          {...focusHandlers}
          onPointerDownCapture={handleControlPanelPointerDownCapture}
          onFocusOutside={(event) => {
            if (colorPickerInteractionRef.current) event.preventDefault();
          }}
          onInteractOutside={(event) => {
            if (!colorPickerInteractionRef.current) return;
            event.preventDefault();
            releaseColorPickerInteraction();
          }}
        >
          <div className={calloutColorFieldsCn}>
            <div className={calloutCompactColorFieldCn} title={borderColorInputLabel}>
              <span className="display-title">{borderColorCompactLabel}</span>
              <input
                ref={borderColorInputRef}
                type="color"
                className={calloutColorInputCn}
                value={borderColorValue}
                disabled={disabled}
                aria-label={borderColorInputLabel}
                title={borderColorInputLabel}
                onPointerDown={handleColorPointerDown}
                onInput={handleBorderColorInput}
                onChange={handleColorChange}
              />
            </div>
            <div
              className={calloutCompactColorFieldCn}
              title={backgroundColorInputLabel}
            >
              <span className="display-title">{backgroundColorCompactLabel}</span>
              <input
                ref={backgroundColorInputRef}
                type="color"
                className={calloutColorInputCn}
                value={backgroundColorValue}
                disabled={disabled}
                aria-label={backgroundColorInputLabel}
                title={backgroundColorInputLabel}
                onPointerDown={handleColorPointerDown}
                onInput={handleBackgroundColorInput}
                onChange={handleColorChange}
              />
            </div>
          </div>
          <label className={calloutCompactWidthFieldCn}>
            <span>{borderWidthCompactLabel}</span>
            <span className={calloutBorderWidthSelectWrapCn}>
              <span
                className={calloutWidthPreviewCn}
                style={{'--tiptap-callout-width-preview': selectedBorderWidth} as CSSProperties}
                aria-hidden="true"
              />
              <select
                className={calloutBorderWidthSelectCn}
                value={selectedBorderWidth}
                disabled={disabled}
                aria-label={borderWidthLabel}
                onPointerDown={() => onRememberSelection()}
                onChange={handleBorderWidthChange}
              >
                {borderWidthOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </span>
          </label>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function getColorInputValue(color: string, fallbackColor: string) {
  return /^#[0-9a-f]{6}$/i.test(color) ? color : fallbackColor;
}

const calloutToolbarButtonWrapCn = 'tiptap-editor-callout-toolbar-button-wrap';

const calloutToolbarButtonRecipe = makeRecipe('tiptap-editor-callout-toolbar-button');

const calloutUnsetButtonRecipe = makeRecipe('tiptap-editor-callout-unset-button');

const calloutControlPanelCn = 'tiptap-editor-callout-control-panel';

const calloutColorFieldsCn = 'tiptap-editor-callout-color-fields';

const calloutCompactColorFieldCn = 'tiptap-editor-callout-compact-color-field';

const calloutCompactWidthFieldCn = 'tiptap-editor-callout-compact-width-field';

const calloutColorInputCn = 'tiptap-editor-callout-color-input';

const calloutBorderWidthSelectWrapCn = 'tiptap-editor-callout-border-width-select-wrap';

const calloutWidthPreviewCn = 'tiptap-editor-callout-width-preview';

const calloutBorderWidthSelectCn = 'tiptap-editor-callout-border-width-select';
