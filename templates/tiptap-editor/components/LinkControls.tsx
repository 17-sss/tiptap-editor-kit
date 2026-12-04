import {cx, makeRecipe} from '../utils';
import type {ChangeEvent, KeyboardEvent, ReactElement} from 'react';

import {Popover} from 'radix-ui';

interface LinkControlsProps {
  closeOnSelect?: boolean;
  value: string;
  disabled: boolean;
  canOpen: boolean;
  labels: LinkControlsLabels;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onOpen: () => void;
  onApply: () => void;
  onUnset: () => void;
}

export interface LinkControlsLabels {
  url: string;
  open: string;
  apply: string;
  remove: string;
}

export function LinkControls({
  closeOnSelect = true,
  value,
  disabled,
  canOpen,
  labels,
  onChange,
  onOpen,
  onApply,
  onUnset,
}: LinkControlsProps) {
  const canApply = !disabled && (canOpen || !value.trim());
  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (canApply) onApply();
  };

  return (
    <div className={linkControlsCn}>
      <input
        className={linkInputCn}
        value={value}
        disabled={disabled}
        aria-label={labels.url}
        placeholder="https://example.com"
        onChange={onChange}
        onKeyDown={handleInputKeyDown}
      />
      <div className={linkActionRowCn}>
        <button
          type="button"
          className={linkActionButtonCn}
          disabled={disabled || !canOpen}
          onClick={onOpen}
        >
          {labels.open}
        </button>
        <OptionalPopoverClose enabled={closeOnSelect}>
          <button
            type="button"
            className={linkActionButtonCn}
            disabled={!canApply}
            onClick={onApply}
          >
            {labels.apply}
          </button>
        </OptionalPopoverClose>
        <OptionalPopoverClose enabled={closeOnSelect}>
          <button
            type="button"
            className={linkActionButtonCn}
            disabled={disabled}
            onClick={onUnset}
          >
            {labels.remove}
          </button>
        </OptionalPopoverClose>
      </div>
    </div>
  );
}

interface OptionalPopoverCloseProps {
  enabled: boolean;
  children: ReactElement;
}

function OptionalPopoverClose({enabled, children}: OptionalPopoverCloseProps) {
  if (!enabled) return children;
  return <Popover.Close asChild>{children}</Popover.Close>;
}

const linkControlsCn = 'tiptap-editor-link-controls';

const linkInputCn = 'tiptap-editor-link-input';

const linkActionRowCn = 'tiptap-editor-link-action-row';

const linkActionButtonCn = 'tiptap-editor-link-action-button';
