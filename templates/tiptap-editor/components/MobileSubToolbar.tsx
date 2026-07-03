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
  applyDensity?: boolean;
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
  applyDensity,
  onBack,
  onLinkChange,
  onApplyLink,
  onUnsetLink,
}: MobileSubToolbarProps) {
  return (
    <>
      <div className={toolbarGroupCn(applyDensity)} role="group">
        <ToolbarButton
          applyDensity={applyDensity}
          label={labels.back}
          icon={<ArrowLeftIcon aria-hidden="true" />}
          onClick={onBack}
        />
        <span className={mobileToolbarTitleCn(applyDensity)}>{labels.title}</span>
      </div>
      <ToolbarSeparator applyDensity={applyDensity} />
      <LinkControls
        applyDensity={applyDensity}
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

const toolbarGroupCn = (applyDensity?: boolean) => cx('tiptap-editor-toolbar-group', applyDensity ? 'tiptap-editor-toolbar-group--density' : '');

const mobileToolbarTitleCn = (applyDensity?: boolean) => cx('tiptap-editor-mobile-toolbar-title', applyDensity ? 'tiptap-editor-mobile-toolbar-title--density' : '');
