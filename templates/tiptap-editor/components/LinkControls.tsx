import {cx, makeRecipe} from '../utils';
import {ChangeEvent, KeyboardEvent, ReactElement} from 'react';

import {Popover} from 'radix-ui';

interface LinkControlsProps {
  closeOnSelect?: boolean;
  value: string;
  disabled: boolean;
  applyDensity?: boolean;
  labels: LinkControlsLabels;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onApply: () => void;
  onUnset: () => void;
}

export interface LinkControlsLabels {
  url: string;
  apply: string;
  remove: string;
}

export function LinkControls({
  closeOnSelect = true,
  value,
  disabled,
  applyDensity,
  labels,
  onChange,
  onApply,
  onUnset,
}: LinkControlsProps) {
  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') onApply();
  };

  return (
    <div className={linkControlsCn(applyDensity)}>
      <input
        className={linkInputCn(applyDensity)}
        value={value}
        disabled={disabled}
        aria-label={labels.url}
        placeholder="https://example.com"
        onChange={onChange}
        onKeyDown={handleInputKeyDown}
      />
      <div className={linkActionRowCn(applyDensity)}>
        <OptionalPopoverClose enabled={closeOnSelect}>
          <button
            type="button"
            className={linkActionButtonCn(applyDensity)}
            disabled={disabled}
            onClick={onApply}
          >
            {labels.apply}
          </button>
        </OptionalPopoverClose>
        <OptionalPopoverClose enabled={closeOnSelect}>
          <button
            type="button"
            className={linkActionButtonCn(applyDensity)}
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

const linkControlsCn = (applyDensity?: boolean) => cx('tiptap-editor-link-controls', applyDensity ? 'tiptap-editor-link-controls--density' : '');

const linkInputCn = (applyDensity?: boolean) => cx('tiptap-editor-link-input', applyDensity ? 'tiptap-editor-link-input--density' : '');

const linkActionRowCn = (applyDensity?: boolean) => cx('tiptap-editor-link-action-row', applyDensity ? 'tiptap-editor-link-action-row--density' : '');

const linkActionButtonCn = (applyDensity?: boolean) => cx('tiptap-editor-link-action-button', applyDensity ? 'tiptap-editor-link-action-button--density' : '');
