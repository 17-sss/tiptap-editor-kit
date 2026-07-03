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
          onClick={onOpen}
        />
      </Popover.Trigger>
      <Popover.Portal container={portalContainer ?? undefined}>
        <Popover.Content className={popoverContentCn} sideOffset={6} align="start">
          <LinkControls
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

const popoverContentCn = 'tiptap-editor-popover-content';
