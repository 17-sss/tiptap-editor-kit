import {MouseEvent, ReactNode} from 'react';

import {DropdownMenu} from 'radix-ui';
import {ChevronDownIcon} from '../icons';

import {cx, makeRecipe} from '../utils';

import {ToolbarMenuItem} from '../types';
import {ToolbarButton} from './ToolbarButton';

interface ToolbarDropdownProps {
  label: string;
  icon: ReactNode;
  active?: boolean;
  disabled?: boolean;
  applyDensity?: boolean;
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
  applyDensity,
  items = [],
  portalContainer,
  onOpen,
  onClick,
}: ToolbarDropdownProps) {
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
        applyDensity={applyDensity}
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
        className={dropdownContentCn(applyDensity)}
        sideOffset={6}
        align="start"
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        {items.map(
          ({key, label: itemLabel, icon: itemIcon, active: itemActive, disabled, onSelect}) => (
            <DropdownMenu.Item
              key={key}
              className={dropdownItemRecipe({
                active: Boolean(itemActive),
                density: applyDensity,
              })}
              disabled={disabled}
              onMouseDown={handleItemMouseDown}
              onSelect={onSelect}
            >
              {itemIcon ? (
                <span className={dropdownItemIconCn(applyDensity)}>{itemIcon}</span>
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
            density: applyDensity,
            disabled: Boolean(disabled),
          })}
          data-active={active ? 'true' : undefined}
          data-disabled={disabled ? 'true' : undefined}
        >
          <button
            type="button"
            className={dropdownSplitPrimaryButtonCn(applyDensity)}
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
              className={dropdownSplitChevronButtonCn(applyDensity)}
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
        className={dropdownTriggerRecipe({active: Boolean(active), density: applyDensity})}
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

const dropdownContentCn = (applyDensity?: boolean) => cx('tiptap-editor-dropdown-content', applyDensity ? 'tiptap-editor-dropdown-content--density' : '');

const dropdownSplitTriggerRecipe = makeRecipe('tiptap-editor-dropdown-split-trigger');

const dropdownSplitPrimaryButtonCn = (applyDensity?: boolean) => cx('tiptap-editor-dropdown-split-primary-button', applyDensity ? 'tiptap-editor-dropdown-split-primary-button--density' : '');

const dropdownSplitChevronButtonCn = (applyDensity?: boolean) => cx('tiptap-editor-dropdown-split-chevron-button', applyDensity ? 'tiptap-editor-dropdown-split-chevron-button--density' : '');

const dropdownItemRecipe = makeRecipe('tiptap-editor-dropdown-item');

const dropdownItemIconCn = (applyDensity?: boolean) => cx('tiptap-editor-dropdown-item-icon', applyDensity ? 'tiptap-editor-dropdown-item-icon--density' : '');
