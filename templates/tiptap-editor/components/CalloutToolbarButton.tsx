import {
  CSSProperties,
  ChangeEvent,
  FormEvent,
  MouseEvent,
  PointerEvent,
  ReactNode,
  useRef,
} from 'react';

import {Popover} from 'radix-ui';
import {ClearIcon} from '../icons';

import {cx, makeRecipe} from '../utils';

import {TiptapCalloutBorderWidth} from '../types';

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
  applyDensity?: boolean;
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
  applyDensity,
  portalContainer,
  unsetLabel,
  unsetVisible = active,
  onRememberSelection,
  onBorderColorInput,
  onBackgroundColorInput,
  onBorderWidthSelect,
  onUnset,
}: CalloutToolbarButtonProps) {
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
            className={calloutToolbarButtonRecipe({active, density: applyDensity})}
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
            className={calloutUnsetButtonRecipe({density: applyDensity})}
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
          className={calloutControlPanelCn(applyDensity)}
          sideOffset={6}
          align="start"
          onCloseAutoFocus={(event) => event.preventDefault()}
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
          <div className={calloutColorFieldsCn(applyDensity)}>
            <div className={calloutCompactColorFieldCn(applyDensity)} title={borderColorInputLabel}>
              <span className="display-title">{borderColorCompactLabel}</span>
              <input
                ref={borderColorInputRef}
                type="color"
                className={calloutColorInputCn(applyDensity)}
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
              className={calloutCompactColorFieldCn(applyDensity)}
              title={backgroundColorInputLabel}
            >
              <span className="display-title">{backgroundColorCompactLabel}</span>
              <input
                ref={backgroundColorInputRef}
                type="color"
                className={calloutColorInputCn(applyDensity)}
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
          <label className={calloutCompactWidthFieldCn(applyDensity)}>
            <span>{borderWidthCompactLabel}</span>
            <span className={calloutBorderWidthSelectWrapCn(applyDensity)}>
              <span
                className={calloutWidthPreviewCn(applyDensity)}
                style={{'--tiptap-callout-width-preview': selectedBorderWidth} as CSSProperties}
                aria-hidden="true"
              />
              <select
                className={calloutBorderWidthSelectCn(applyDensity)}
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

const calloutControlPanelCn = (applyDensity?: boolean) => cx('tiptap-editor-callout-control-panel', applyDensity ? 'tiptap-editor-callout-control-panel--density' : '');

const calloutColorFieldsCn = (applyDensity?: boolean) => cx('tiptap-editor-callout-color-fields', applyDensity ? 'tiptap-editor-callout-color-fields--density' : '');

const calloutCompactColorFieldCn = (applyDensity?: boolean) => cx('tiptap-editor-callout-compact-color-field', applyDensity ? 'tiptap-editor-callout-compact-color-field--density' : '');

const calloutCompactWidthFieldCn = (applyDensity?: boolean) => cx('tiptap-editor-callout-compact-width-field', applyDensity ? 'tiptap-editor-callout-compact-width-field--density' : '');

const calloutColorInputCn = (applyDensity?: boolean) => cx('tiptap-editor-callout-color-input', applyDensity ? 'tiptap-editor-callout-color-input--density' : '');

const calloutBorderWidthSelectWrapCn = (applyDensity?: boolean) => cx('tiptap-editor-callout-border-width-select-wrap', applyDensity ? 'tiptap-editor-callout-border-width-select-wrap--density' : '');

const calloutWidthPreviewCn = (applyDensity?: boolean) => cx('tiptap-editor-callout-width-preview', applyDensity ? 'tiptap-editor-callout-width-preview--density' : '');

const calloutBorderWidthSelectCn = (applyDensity?: boolean) => cx('tiptap-editor-callout-border-width-select', applyDensity ? 'tiptap-editor-callout-border-width-select--density' : '');
