import {cx, makeRecipe} from '../utils';
import {ChangeEvent} from 'react';

import {Popover} from 'radix-ui';
import {LinkIcon} from '../icons';

import {LinkControls, LinkControlsLabels} from './LinkControls';
import {ToolbarButton} from './ToolbarButton';

interface LinkPopoverProps {
  label: string;
  linkControlsLabels: LinkControlsLabels;
  active: boolean;
  value: string;
  disabled: boolean;
  applyDensity?: boolean;
  portalContainer?: HTMLElement | null;
  onOpen: () => void;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onApply: () => void;
  onUnset: () => void;
}

export function LinkPopover({
  label,
  linkControlsLabels,
  active,
  value,
  disabled,
  applyDensity,
  portalContainer,
  onOpen,
  onChange,
  onApply,
  onUnset,
}: LinkPopoverProps) {
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <ToolbarButton
          label={label}
          icon={<LinkIcon aria-hidden="true" />}
          active={active}
          disabled={disabled}
          applyDensity={applyDensity}
          onClick={onOpen}
        />
      </Popover.Trigger>
      <Popover.Portal container={portalContainer ?? undefined}>
        <Popover.Content className={popoverContentCn(applyDensity)} sideOffset={6} align="start">
          <LinkControls
            applyDensity={applyDensity}
            labels={linkControlsLabels}
            value={value}
            disabled={disabled}
            onChange={onChange}
            onApply={onApply}
            onUnset={onUnset}
          />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

const popoverContentCn = (applyDensity?: boolean) => cx('tiptap-editor-popover-content', applyDensity ? 'tiptap-editor-popover-content--density' : '');
