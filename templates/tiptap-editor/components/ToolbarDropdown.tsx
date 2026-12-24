import type {MouseEvent, ReactNode} from 'react';

import {DropdownMenu} from 'radix-ui';
import {ChevronDownIcon} from '../icons';

import {makeRecipe} from '../utils';

import type {ToolbarMenuItem} from '../types';
import {ToolbarButton} from './ToolbarButton';
import {useRestoreFocusOnEscape} from './useRestoreFocusOnEscape';

interface ToolbarDropdownProps {
  label: string;
  icon: ReactNode;
  active?: boolean;
  disabled?: boolean;
  items?: ToolbarMenuItem[];
  portalContainer?: HTMLElement | null;
  onOpen?: () => void;
  onClick?: () => void;
}

export function ToolbarDropdown({
  label,
  icon,
  active,
  disabled,
  items = [],
  portalContainer,
  onOpen,
  onClick,
}: ToolbarDropdownProps) {
  const focusHandlers = useRestoreFocusOnEscape();
  const handleTriggerMouseDown = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
  };

  const handlePrimaryClick = () => {
    if (disabled) return;
    onClick?.();
  };

  const handleItemMouseDown = (event: MouseEvent<HTMLDivElement>) => {
    event.preventDefault();
  };

  const handleOpenChange = (open: boolean) => {
    if (open) onOpen?.();
  };
  const hasDropdownItems = items.length > 0;

  if (!hasDropdownItems) {
    return (
      <ToolbarButton
        label={label}
        icon={icon}
        active={active}
        disabled={disabled || !onClick}
        onClick={handlePrimaryClick}
      />
    );
  }

  const dropdownContent = (
    <DropdownMenu.Portal container={portalContainer ?? undefined}>
      <DropdownMenu.Content
        className={dropdownContentCn}
        sideOffset={6}
        align="start"
        {...focusHandlers}
      >
        {items.map(
          ({key, label: itemLabel, icon: itemIcon, active: itemActive, disabled, onSelect}) => (
            <DropdownMenu.Item
              key={key}
              className={dropdownItemRecipe({active: Boolean(itemActive)})}
              aria-current={itemActive || undefined}
              disabled={disabled}
              onMouseDown={handleItemMouseDown}
              onSelect={onSelect}
            >
              {itemIcon ? (
                <span className={dropdownItemIconCn}>{itemIcon}</span>
              ) : null}
              <span>{itemLabel}</span>
            </DropdownMenu.Item>
          ),
        )}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  );

  if (onClick) {
    return (
      <DropdownMenu.Root onOpenChange={handleOpenChange}>
        <div
          className={dropdownSplitTriggerRecipe({
            active: Boolean(active),
            disabled: Boolean(disabled),
          })}
          data-active={active ? 'true' : undefined}
          data-disabled={disabled ? 'true' : undefined}
        >
          <button
            type="button"
            className={dropdownSplitPrimaryButtonCn}
            disabled={disabled}
            aria-label={label}
            aria-pressed={active ?? undefined}
            title={label}
            onMouseDown={handleTriggerMouseDown}
            onClick={handlePrimaryClick}
          >
            {icon}
          </button>
          <DropdownMenu.Trigger asChild>
            <button
              type="button"
              className={dropdownSplitChevronButtonCn}
              disabled={disabled}
              aria-label={label}
              title={label}
              onMouseDown={handleTriggerMouseDown}
            >
              <ChevronDownIcon aria-hidden="true" />
            </button>
          </DropdownMenu.Trigger>
        </div>
        {dropdownContent}
      </DropdownMenu.Root>
    );
  }

  return (
    <DropdownMenu.Root onOpenChange={handleOpenChange}>
      <DropdownMenu.Trigger
        className={dropdownTriggerRecipe({active: Boolean(active)})}
        disabled={disabled}
        aria-label={label}
        title={label}
        data-active={active ? 'true' : undefined}
        onMouseDown={handleTriggerMouseDown}
      >
        {icon}
        <ChevronDownIcon aria-hidden="true" />
      </DropdownMenu.Trigger>
      {dropdownContent}
    </DropdownMenu.Root>
  );
}

const dropdownTriggerRecipe = makeRecipe('tiptap-editor-dropdown-trigger');

const dropdownContentCn = 'tiptap-editor-dropdown-content';

const dropdownSplitTriggerRecipe = makeRecipe('tiptap-editor-dropdown-split-trigger');

const dropdownSplitPrimaryButtonCn = 'tiptap-editor-dropdown-split-primary-button';

const dropdownSplitChevronButtonCn = 'tiptap-editor-dropdown-split-chevron-button';

const dropdownItemRecipe = makeRecipe('tiptap-editor-dropdown-item');

const dropdownItemIconCn = 'tiptap-editor-dropdown-item-icon';
