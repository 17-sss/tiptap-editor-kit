import {cx, makeRecipe} from '../utils';
import {ChangeEvent} from 'react';

import {ArrowLeftIcon} from '../icons';

import {LinkControls, LinkControlsLabels} from './LinkControls';
import {ToolbarButton} from './ToolbarButton';
import {ToolbarSeparator} from './ToolbarSeparator';

interface MobileSubToolbarProps {
  labels: MobileSubToolbarLabels;
  linkValue: string;
  disabled: boolean;
  onBack: () => void;
  onLinkChange: (event: ChangeEvent<HTMLInputElement>) => void;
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
  onBack,
  onLinkChange,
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
        onChange={onLinkChange}
        onApply={onApplyLink}
        onUnset={onUnsetLink}
      />
    </>
  );
}

const toolbarGroupCn = 'tiptap-editor-toolbar-group';

const mobileToolbarTitleCn = 'tiptap-editor-mobile-toolbar-title';
