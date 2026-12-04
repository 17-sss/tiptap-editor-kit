import {cx, makeRecipe} from '../utils';
import type {ChangeEvent} from 'react';

import {ArrowLeftIcon} from '../icons';

import {LinkControls, type LinkControlsLabels} from './LinkControls';
import {ToolbarButton} from './ToolbarButton';
import {ToolbarSeparator} from './ToolbarSeparator';

interface MobileSubToolbarProps {
  labels: MobileSubToolbarLabels;
  linkValue: string;
  disabled: boolean;
  canOpenLink: boolean;
  onBack: () => void;
  onLinkChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onOpenLink: () => void;
  onApplyLink: () => void;
  onUnsetLink: () => void;
}

export interface MobileSubToolbarLabels {
  back: string;
  title: string;
  linkControls: LinkControlsLabels;
}

export function MobileSubToolbar({
  labels,
  linkValue,
  disabled,
  canOpenLink,
  onBack,
  onLinkChange,
  onOpenLink,
  onApplyLink,
  onUnsetLink,
}: MobileSubToolbarProps) {
  return (
    <>
      <div className={toolbarGroupCn} role="group">
        <ToolbarButton
          label={labels.back}
          icon={<ArrowLeftIcon aria-hidden="true" />}
          onClick={onBack}
        />
        <span className={mobileToolbarTitleCn}>{labels.title}</span>
      </div>
      <ToolbarSeparator />
      <LinkControls
        closeOnSelect={false}
        labels={labels.linkControls}
        value={linkValue}
        disabled={disabled}
        canOpen={canOpenLink}
        onChange={onLinkChange}
        onOpen={onOpenLink}
        onApply={onApplyLink}
        onUnset={onUnsetLink}
      />
    </>
  );
}

const toolbarGroupCn = 'tiptap-editor-toolbar-group';

const mobileToolbarTitleCn = 'tiptap-editor-mobile-toolbar-title';
